#![cfg(test)]

use super::*;
use soroban_sdk::{
    testutils::{Address as _, Ledger},
    token::{Client as TokenClient, StellarAssetClient},
    Address, Env, String,
};
use vigil_target::VigilTargetDemo;

struct Harness<'a> {
    env: Env,
    vault_id: Address,
    vault: VigilVaultClient<'a>,
    target_id: Address,
    token_id: Address,
    token: TokenClient<'a>,
    owner: Address,
    keeper: Address,
    attacker: Address,
}

fn setup<'a>() -> Harness<'a> {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().with_mut(|li| {
        li.protocol_version = 30;
        li.sequence_number = 10_000;
        li.max_entry_ttl = 3_110_400;
        li.min_persistent_entry_ttl = 4_096;
    });

    let vault_id = env.register(VigilVault, ());
    let target_id = env.register(VigilTargetDemo, ());

    let token_admin = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(token_admin);
    let token_id = sac.address();
    let sac_admin = StellarAssetClient::new(&env, &token_id);

    let owner = Address::generate(&env);
    let keeper = Address::generate(&env);
    let attacker = Address::generate(&env);
    sac_admin.mint(&owner, &1_000_000_000); // 100 XLM

    let vault = VigilVaultClient::new(&env, &vault_id);
    let token = TokenClient::new(&env, &token_id);

    Harness {
        env,
        vault_id,
        vault,
        target_id,
        token_id,
        token,
        owner,
        keeper,
        attacker,
    }
}

fn default_register(h: &Harness, initial_delay: u32, deposit: i128) -> u64 {
    h.vault.register_policy(
        &h.owner,
        &h.target_id,
        &h.token_id,
        &String::from_str(&h.env, "Core Pool Protection"),
        &TtlScope::InstanceAndCode,
        &200_000,
        &100,
        &250_000,
        &1_000,       // interval_ledgers
        &1_000_000,   // min_bounty = 0.10 XLM
        &5_000_000,   // max_bounty = 0.50 XLM
        &400,         // ramp_ledgers
        &0,           // unlimited bumps
        &initial_delay,
        &deposit,
    )
}

#[test]
fn test_01_register_and_execute_honest_bump_extends_target_and_pays_min_bounty() {
    let h = setup();
    let pid = default_register(&h, 0, 50_000_000);

    let q = h.vault.quote_bounty(&pid);
    assert!(q.is_eligible);
    assert_eq!(q.overdue_ledgers, 0);
    assert_eq!(q.current_bounty, 1_000_000);

    let receipt = h.vault.execute_bump(&pid, &h.keeper);
    assert_eq!(receipt.bounty_paid, 1_000_000);
    assert_eq!(receipt.budget_remaining, 49_000_000);
    assert_eq!(receipt.next_eligible_ledger, 11_000);
    assert_eq!(receipt.bump_count, 1);
    assert_eq!(h.token.balance(&h.keeper), 1_000_000);

    let solv = h.vault.audit_solvency(&h.token_id);
    assert!(solv.is_solvent);
    assert_eq!(solv.live_balance, 49_000_000);
    assert_eq!(solv.total_accounted, 49_000_000);
    assert_eq!(solv.unattributed_surplus, 0);
}

#[test]
fn test_02_reverse_dutch_auction_ramps_linearly_and_caps_at_max() {
    let h = setup();
    let pid = default_register(&h, 100, 50_000_000); // eligible at 10,100

    // Halfway through 400-ledger ramp -> overdue=200 -> 1M + (4M * 200 / 400) = 3M
    h.env.ledger().with_mut(|li| li.sequence_number = 10_300);
    let q_mid = h.vault.quote_bounty(&pid);
    assert_eq!(q_mid.overdue_ledgers, 200);
    assert_eq!(q_mid.current_bounty, 3_000_000);

    // Past ramp ceiling -> overdue=900 -> capped strictly at max_bounty = 5M
    h.env.ledger().with_mut(|li| li.sequence_number = 11_000);
    let q_max = h.vault.quote_bounty(&pid);
    assert_eq!(q_max.current_bounty, 5_000_000);

    let receipt = h.vault.execute_bump(&pid, &h.keeper);
    assert_eq!(receipt.bounty_paid, 5_000_000);
    assert_eq!(h.token.balance(&h.keeper), 5_000_000);
}

#[test]
fn test_03_attack_premature_bump_farming_rejected() {
    let h = setup();
    let pid = default_register(&h, 0, 50_000_000);
    h.vault.execute_bump(&pid, &h.keeper);

    // Attacker tries immediate second bump 1 ledger later (cooldown requires +1,000)
    h.env.ledger().with_mut(|li| li.sequence_number = 10_001);
    let res = h.vault.try_execute_bump(&pid, &h.attacker);
    assert_eq!(res, Err(Ok(VigilError::TooEarlyToBump)));
    assert_eq!(h.token.balance(&h.attacker), 0);
}

#[test]
fn test_04_attack_initial_delay_bypass_rejected() {
    let h = setup();
    let pid = default_register(&h, 500, 50_000_000); // eligible at 10,500
    h.env.ledger().with_mut(|li| li.sequence_number = 10_499);
    let res = h.vault.try_execute_bump(&pid, &h.attacker);
    assert_eq!(res, Err(Ok(VigilError::TooEarlyToBump)));
}

#[test]
fn test_05_attack_paused_policy_drain_rejected() {
    let h = setup();
    let pid = default_register(&h, 0, 50_000_000);
    h.vault.pause_policy(&pid);
    let res = h.vault.try_execute_bump(&pid, &h.attacker);
    assert_eq!(res, Err(Ok(VigilError::PolicyPaused)));

    // Owner resumes -> honest keeper succeeds
    h.vault.resume_policy(&pid);
    let r = h.vault.execute_bump(&pid, &h.keeper);
    assert_eq!(r.bump_count, 1);
}

#[test]
fn test_06_attack_insufficient_budget_rejected_and_solvency_preserved() {
    let h = setup();
    // Deposit 1.5M (enough for 1 min_bounty=1M, NOT enough for ramped 5M)
    let pid = default_register(&h, 0, 1_500_000);
    h.env.ledger().with_mut(|li| li.sequence_number = 10_500); // ramped to 5M
    let res = h.vault.try_execute_bump(&pid, &h.attacker);
    assert_eq!(res, Err(Ok(VigilError::InsufficientBudget)));

    let solv = h.vault.audit_solvency(&h.token_id);
    assert!(solv.is_solvent);
    assert_eq!(solv.live_balance, 1_500_000);
}

#[test]
fn test_07_attack_unregistered_policy_rejected() {
    let h = setup();
    let res = h.vault.try_execute_bump(&999, &h.attacker);
    assert_eq!(res, Err(Ok(VigilError::PolicyNotFound)));
}

#[test]
fn test_08_attack_keeper_equals_target_rejected() {
    let h = setup();
    let pid = default_register(&h, 0, 50_000_000);
    let res = h.vault.try_execute_bump(&pid, &h.target_id);
    assert_eq!(res, Err(Ok(VigilError::KeeperCannotBeTarget)));
}

#[test]
fn test_09_attack_self_targeting_vault_rejected() {
    let h = setup();
    let res = h.vault.try_register_policy(
        &h.owner,
        &h.vault_id,
        &h.token_id,
        &String::from_str(&h.env, "Self Loop"),
        &TtlScope::InstanceAndCode,
        &100_000,
        &10,
        &100_000,
        &100,
        &1_000_000,
        &2_000_000,
        &100,
        &0,
        &0,
        &10_000_000,
    );
    assert_eq!(res, Err(Ok(VigilError::InvalidTarget)));
}

#[test]
fn test_10_attack_max_bumps_cap_enforced() {
    let h = setup();
    let pid = h.vault.register_policy(
        &h.owner,
        &h.target_id,
        &h.token_id,
        &String::from_str(&h.env, "Capped 1 Bump"),
        &TtlScope::InstanceOnly,
        &150_000,
        &50,
        &150_000,
        &10,
        &1_000_000,
        &2_000_000,
        &10,
        &1, // max 1 bump
        &0,
        &20_000_000,
    );
    h.vault.execute_bump(&pid, &h.keeper);
    h.env.ledger().with_mut(|li| li.sequence_number = 10_050);
    let res = h.vault.try_execute_bump(&pid, &h.attacker);
    assert_eq!(res, Err(Ok(VigilError::BumpLimitReached)));
}

#[test]
fn test_11_permissionless_top_up_and_owner_withdraw_exact_solvency() {
    let h = setup();
    let pid = default_register(&h, 0, 10_000_000);

    // Community funder tops up policy
    let community = Address::generate(&h.env);
    let sac_admin = StellarAssetClient::new(&h.env, &h.token_id);
    sac_admin.mint(&community, &5_000_000);
    let new_budget = h.vault.top_up_policy(&pid, &community, &5_000_000);
    assert_eq!(new_budget, 15_000_000);

    // Owner withdraws 4M; attempting to raid community's 5M via 12M withdraw must fail!
    assert_eq!(h.vault.withdraw_budget(&pid, &4_000_000), 11_000_000);
    let over = h.vault.try_withdraw_budget(&pid, &12_000_000);
    assert_eq!(over, Err(Ok(VigilError::CannotDrainCommunityFunds)));

    let solv = h.vault.audit_solvency(&h.token_id);
    assert!(solv.is_solvent);
    assert_eq!(solv.live_balance, 11_000_000);
    assert_eq!(solv.total_accounted, 11_000_000);
}

#[test]
fn test_12_scope_modes_instance_only_and_code_only() {
    let h = setup();
    let p_inst = h.vault.register_policy(
        &h.owner,
        &h.target_id,
        &h.token_id,
        &String::from_str(&h.env, "Instance Only"),
        &TtlScope::InstanceOnly,
        &120_000,
        &50,
        &150_000,
        &100,
        &500_000,
        &1_000_000,
        &50,
        &0,
        &0,
        &10_000_000,
    );
    let p_code = h.vault.register_policy(
        &h.owner,
        &h.target_id,
        &h.token_id,
        &String::from_str(&h.env, "Code Only"),
        &TtlScope::CodeOnly,
        &120_000,
        &50,
        &150_000,
        &100,
        &500_000,
        &1_000_000,
        &50,
        &0,
        &0,
        &10_000_000,
    );
    assert_eq!(h.vault.execute_bump(&p_inst, &h.keeper).bounty_paid, 500_000);
    assert_eq!(h.vault.execute_bump(&p_code, &h.keeper).bounty_paid, 500_000);
    let stats = h.vault.get_stats();
    assert_eq!(stats.policy_count, 2);
    assert_eq!(stats.total_bumps_executed, 2);
    assert_eq!(stats.total_bounties_paid_stroops, 1_000_000);
}

#[test]
fn test_13_invalid_registration_bounds_rejected() {
    let h = setup();
    // min_bounty > max_bounty
    assert_eq!(
        h.vault.try_register_policy(
            &h.owner,
            &h.target_id,
            &h.token_id,
            &String::from_str(&h.env, "Bad Bounty"),
            &TtlScope::InstanceAndCode,
            &100_000,
            &10,
            &100_000,
            &100,
            &5_000_000,
            &1_000_000,
            &100,
            &0,
            &0,
            &10_000_000,
        ),
        Err(Ok(VigilError::InvalidBountyRange))
    );
    // min_extension > max_extension
    assert_eq!(
        h.vault.try_register_policy(
            &h.owner,
            &h.target_id,
            &h.token_id,
            &String::from_str(&h.env, "Bad Bounds"),
            &TtlScope::InstanceAndCode,
            &100_000,
            &500,
            &100,
            &100,
            &1_000_000,
            &2_000_000,
            &100,
            &0,
            &0,
            &10_000_000,
        ),
        Err(Ok(VigilError::InvalidExtensionBounds))
    );
}

#[test]
fn test_14_update_auction_params_live() {
    let h = setup();
    let pid = default_register(&h, 0, 50_000_000);
    h.vault
        .update_auction_params(&pid, &250, &200_000, &800_000, &100);
    let pol = h.vault.get_policy(&pid);
    assert_eq!(pol.interval_ledgers, 250);
    assert_eq!(pol.min_bounty, 200_000);
    assert_eq!(pol.max_bounty, 800_000);
    assert_eq!(pol.ramp_ledgers, 100);
}

#[test]
fn test_15_atomic_multi_contract_dag_policy_extends_3_targets_in_one_tx() {
    let h = setup();
    let target_b = h.env.register(VigilTargetDemo, ());
    let target_c = h.env.register(VigilTargetDemo, ());
    let targets = vec![&h.env, h.target_id.clone(), target_b.clone(), target_c.clone()];

    let pid = h.vault.register_graph_policy(
        &h.owner,
        &targets,
        &h.token_id,
        &String::from_str(&h.env, "DeFi 3-Node Protocol DAG"),
        &TtlScope::InstanceAndCode,
        &250_000,
        &100,
        &300_000,
        &1_000,
        &1_500_000,
        &5_000_000,
        &400,
        &0,
        &0,
        &50_000_000,
    );

    let receipt = h.vault.execute_bump(&pid, &h.keeper);
    assert_eq!(receipt.targets_extended, 3);
    assert_eq!(receipt.bounty_paid, 1_500_000);
    assert_eq!(h.token.balance(&h.keeper), 1_500_000);

    let stats = h.vault.get_stats();
    assert_eq!(stats.total_bumps_executed, 1);
    assert_eq!(stats.total_targets_extended, 3);

    // Keeper equal to ANY child node in DAG must be rejected
    h.env.ledger().with_mut(|li| li.sequence_number = 12_000);
    assert_eq!(
        h.vault.try_execute_bump(&pid, &target_c),
        Err(Ok(VigilError::KeeperCannotBeTarget))
    );
}

#[test]
fn test_16_attack_duplicate_and_empty_graph_targets_rejected() {
    let h = setup();
    let empty: Vec<Address> = Vec::new(&h.env);
    assert_eq!(
        h.vault.try_register_graph_policy(
            &h.owner,
            &empty,
            &h.token_id,
            &String::from_str(&h.env, "Empty DAG"),
            &TtlScope::InstanceAndCode,
            &100_000,
            &10,
            &100_000,
            &100,
            &1_000_000,
            &2_000_000,
            &100,
            &0,
            &0,
            &10_000_000,
        ),
        Err(Ok(VigilError::EmptyTargets))
    );

    let dup = vec![&h.env, h.target_id.clone(), h.target_id.clone()];
    assert_eq!(
        h.vault.try_register_graph_policy(
            &h.owner,
            &dup,
            &h.token_id,
            &String::from_str(&h.env, "Dup DAG"),
            &TtlScope::InstanceAndCode,
            &100_000,
            &10,
            &100_000,
            &100,
            &1_000_000,
            &2_000_000,
            &100,
            &0,
            &0,
            &10_000_000,
        ),
        Err(Ok(VigilError::DuplicateTarget))
    );
}

#[test]
fn test_17_atomic_multi_protocol_sweep_batch_and_duplicate_guard() {
    let h = setup();
    let target_b = h.env.register(VigilTargetDemo, ());
    let p1 = default_register(&h, 0, 20_000_000);
    let p2 = h.vault.register_graph_policy(
        &h.owner,
        &vec![&h.env, h.target_id.clone(), target_b],
        &h.token_id,
        &String::from_str(&h.env, "Second Protocol DAG"),
        &TtlScope::InstanceAndCode,
        &200_000,
        &100,
        &250_000,
        &1_000,
        &2_000_000,
        &4_000_000,
        &200,
        &0,
        &0,
        &20_000_000,
    );

    // Duplicate policy ID in batch rejected
    assert_eq!(
        h.vault.try_execute_sweep_batch(&vec![&h.env, p1, p1], &h.keeper),
        Err(Ok(VigilError::DuplicateBatchPolicy))
    );
    // Empty batch rejected
    assert_eq!(
        h.vault.try_execute_sweep_batch(&Vec::new(&h.env), &h.keeper),
        Err(Ok(VigilError::EmptyBatch))
    );

    // Atomic sweep across both policies extends 1 + 2 = 3 targets in 1 TX!
    let receipts = h.vault.execute_sweep_batch(&vec![&h.env, p1, p2], &h.keeper);
    assert_eq!(receipts.len(), 2);
    assert_eq!(h.token.balance(&h.keeper), 3_000_000);
    let stats = h.vault.get_stats();
    assert_eq!(stats.total_bumps_executed, 2);
    assert_eq!(stats.total_targets_extended, 3);
}

#[test]
fn test_18_public_good_co_sponsorship_pro_rata_accounting_and_zero_drift() {
    let h = setup();
    let pid = default_register(&h, 0, 10_000_000); // owner deposits 10M (100% shares)

    // Sponsor B joins BEFORE bump with 10M -> 50% / 50% ownership
    let sponsor_b = Address::generate(&h.env);
    let sac_admin = StellarAssetClient::new(&h.env, &h.token_id);
    sac_admin.mint(&sponsor_b, &20_000_000);
    let pos_b = h.vault.sponsor_policy(&pid, &sponsor_b, &10_000_000);
    assert_eq!(pos_b.redeemable_stroops, 10_000_000);

    // Keeper executes 1M bump -> budget drops 20M -> 19M -> each owns 9.5M!
    h.vault.execute_bump(&pid, &h.keeper);
    let pos_owner_after = h.vault.get_sponsor_position(&pid, &h.owner);
    let pos_b_after = h.vault.get_sponsor_position(&pid, &sponsor_b);
    assert_eq!(pos_owner_after.redeemable_stroops, 9_500_000);
    assert_eq!(pos_b_after.redeemable_stroops, 9_500_000);

    // Owner CANNOT raid sponsor B's 9.5M (trying to withdraw 10M fails!)
    assert_eq!(
        h.vault.try_withdraw_budget(&pid, &10_000_000),
        Err(Ok(VigilError::CannotDrainCommunityFunds))
    );

    // Sponsor B exits 100% of shares -> receives exact 9.5M
    let out_b = h.vault.withdraw_sponsor(&pid, &sponsor_b, &pos_b_after.shares);
    assert_eq!(out_b, 9_500_000);
    assert_eq!(h.token.balance(&sponsor_b), 19_500_000);

    // Exact 0-stroop solvency invariant holds
    let solv = h.vault.audit_solvency(&h.token_id);
    assert!(solv.is_solvent);
    assert_eq!(solv.live_balance, 9_500_000);
    assert_eq!(solv.total_accounted, 9_500_000);
    assert_eq!(solv.unattributed_surplus, 0);
}

#[test]
fn test_19_attack_sponsor_over_withdraw_and_unfunded_attacker_rejected() {
    let h = setup();
    let pid = default_register(&h, 0, 10_000_000);
    assert_eq!(
        h.vault.try_withdraw_sponsor(&pid, &h.attacker, &1),
        Err(Ok(VigilError::InsufficientShares))
    );
    let owner_pos = h.vault.get_sponsor_position(&pid, &h.owner);
    assert_eq!(
        h.vault.try_withdraw_sponsor(&pid, &h.owner, &(owner_pos.shares + 1)),
        Err(Ok(VigilError::InsufficientShares))
    );
}

#[test]
fn test_20_dynamic_dag_target_add_remove_and_last_target_guard() {
    let h = setup();
    let target_b = h.env.register(VigilTargetDemo, ());
    let pid = default_register(&h, 0, 10_000_000);

    // Cannot remove the only target
    assert_eq!(
        h.vault.try_remove_graph_target(&pid, &h.target_id),
        Err(Ok(VigilError::CannotRemoveLastTarget))
    );
    // Cannot add duplicate
    assert_eq!(
        h.vault.try_add_graph_target(&pid, &h.target_id),
        Err(Ok(VigilError::DuplicateTarget))
    );
    // Add child target -> 2 targets
    assert_eq!(h.vault.add_graph_target(&pid, &target_b), 2);
    // Remove root target -> target_b becomes new root (1 target)
    assert_eq!(h.vault.remove_graph_target(&pid, &h.target_id), 1);
    let pol = h.vault.get_policy(&pid);
    assert_eq!(pol.target, target_b);
    assert_eq!(pol.targets.len(), 1);
}

#[test]
fn test_21_attack_batch_sweep_reverts_atomically_if_one_policy_not_ready() {
    let h = setup();
    let p_ready = default_register(&h, 0, 20_000_000);
    let p_locked = default_register(&h, 5_000, 20_000_000);

    assert_eq!(
        h.vault.try_execute_sweep_batch(&vec![&h.env, p_ready, p_locked], &h.keeper),
        Err(Ok(VigilError::TooEarlyToBump))
    );
    // Nothing paid, atomic rollback
    assert_eq!(h.token.balance(&h.keeper), 0);
}

#[test]
fn test_22_sponsor_rounding_invariance_under_odd_bounty_burn() {
    let h = setup();
    // 3 sponsors deposit 10M each -> 30M total; burn 1M -> 29M (indivisible by 3!)
    let pid = default_register(&h, 0, 10_000_000);
    let s2 = Address::generate(&h.env);
    let s3 = Address::generate(&h.env);
    let sac = StellarAssetClient::new(&h.env, &h.token_id);
    sac.mint(&s2, &10_000_000);
    sac.mint(&s3, &10_000_000);
    h.vault.sponsor_policy(&pid, &s2, &10_000_000);
    h.vault.sponsor_policy(&pid, &s3, &10_000_000);

    h.vault.execute_bump(&pid, &h.keeper); // 29,000,000 remaining

    let p1 = h.vault.get_sponsor_position(&pid, &h.owner);
    let p2 = h.vault.get_sponsor_position(&pid, &s2);
    let p3 = h.vault.get_sponsor_position(&pid, &s3);

    let out1 = h.vault.withdraw_sponsor(&pid, &h.owner, &p1.shares);
    let out2 = h.vault.withdraw_sponsor(&pid, &s2, &p2.shares);
    let out3 = h.vault.withdraw_sponsor(&pid, &s3, &p3.shares);

    // Every sponsor gets fair floor share (9,666,666 / 9,666,667 / 9,666,667), total == 29,000,000!
    assert_eq!(out1 + out2 + out3, 29_000_000);
    let solv = h.vault.audit_solvency(&h.token_id);
    assert!(solv.is_solvent);
    assert_eq!(solv.live_balance, 0);
    assert_eq!(solv.total_accounted, 0);
}

// ============================================================================
// VIGIL v3.0 TESTS — BONDED SLA SLASHING, PERPETUAL RUNWAY & HEALTH ORACLE
// ============================================================================

#[test]
fn test_23_v3_bonded_sla_keeper_breach_slashes_and_auto_refills_policy() {
    let h = setup();
    let sla_keeper = Address::generate(&h.env);
    let rescuer = Address::generate(&h.env);
    let sac = StellarAssetClient::new(&h.env, &h.token_id);
    sac.mint(&sla_keeper, &100_000_000);

    // Policy ready at ledger + 100
    let pid = default_register(&h, 100, 30_000_000);

    // SLA keeper bonds 50 XLM with 20-ledger grace and 40% (4000 bps) slash penalty
    let sla = h.vault.bond_sla_keeper(&sla_keeper, &pid, &50_000_000, &20, &4000);
    assert!(sla.active);
    assert_eq!(sla.stake_stroops, 50_000_000);
    assert!(h.vault.is_policy_healthy(&pid));

    // Advance past next_eligible + 20 grace -> SLA BREACHED! Health flips false!
    h.env.ledger().with_mut(|li| li.sequence_number += 125);
    assert!(!h.vault.is_policy_healthy(&pid));

    // Negligent keeper tries to flee by unbonding while overdue -> BLOCKED!
    assert_eq!(
        h.vault.try_unbond_sla_keeper(&sla_keeper, &pid),
        Err(Ok(VigilError::CannotUnbondWhileOverdue))
    );

    // Rival rescuer executes atomic TTL bump + SLA slash!
    let rec = h.vault.execute_bump_and_slash_sla(&pid, &rescuer);
    assert_eq!(rec.total_slashed, 20_000_000); // 40% of 50M
    assert_eq!(rec.rescuer_bonus, 10_000_000); // 50% of slash -> rescuer
    assert_eq!(rec.protocol_refill, 10_000_000); // 50% of slash -> auto-refilled into policy.budget!
    assert_eq!(h.token.balance(&rescuer), rec.normal_bounty + 10_000_000);

    // Health immediately restored after rescue + budget refilled!
    assert!(h.vault.is_policy_healthy(&pid));
    let st = h.vault.get_stats();
    assert_eq!(st.total_sla_slashes, 1);
    assert_eq!(st.total_sla_slashed_stroops, 20_000_000);
    assert!(h.vault.audit_solvency(&h.token_id).is_solvent);
}

#[test]
fn test_24_v3_attack_premature_sla_slash_and_self_rescue_rejected() {
    let h = setup();
    let sla_keeper = Address::generate(&h.env);
    let rescuer = Address::generate(&h.env);
    StellarAssetClient::new(&h.env, &h.token_id).mint(&sla_keeper, &50_000_000);

    let pid = default_register(&h, 100, 30_000_000);
    h.vault.bond_sla_keeper(&sla_keeper, &pid, &20_000_000, &30, &2000);

    // Advance only +110 (inside 30-ledger grace window) -> SlaNotBreachedYet!
    h.env.ledger().with_mut(|li| li.sequence_number += 110);
    assert_eq!(
        h.vault.try_execute_bump_and_slash_sla(&pid, &rescuer),
        Err(Ok(VigilError::SlaNotBreachedYet))
    );

    // Advance past grace, negligent keeper tries to slash themselves -> RescuerCannotBeNegligentKeeper!
    h.env.ledger().with_mut(|li| li.sequence_number += 30);
    assert_eq!(
        h.vault.try_execute_bump_and_slash_sla(&pid, &sla_keeper),
        Err(Ok(VigilError::RescuerCannotBeNegligentKeeper))
    );
}

#[test]
fn test_25_v3_honest_sla_keeper_unbonds_cleanly_when_not_overdue() {
    let h = setup();
    let sla_keeper = Address::generate(&h.env);
    StellarAssetClient::new(&h.env, &h.token_id).mint(&sla_keeper, &40_000_000);

    let pid = default_register(&h, 500, 20_000_000);
    h.vault.bond_sla_keeper(&sla_keeper, &pid, &40_000_000, &20, &2000);

    let refunded = h.vault.unbond_sla_keeper(&sla_keeper, &pid);
    assert_eq!(refunded, 40_000_000);
    assert_eq!(h.token.balance(&sla_keeper), 40_000_000);
    assert!(h.vault.audit_solvency(&h.token_id).is_solvent);
}

#[test]
fn test_26_v3_attack_duplicate_sla_bond_and_invalid_sla_params_rejected() {
    let h = setup();
    let k1 = Address::generate(&h.env);
    let k2 = Address::generate(&h.env);
    let sac = StellarAssetClient::new(&h.env, &h.token_id);
    sac.mint(&k1, &50_000_000);
    sac.mint(&k2, &50_000_000);

    let pid = default_register(&h, 100, 20_000_000);
    // Invalid slash_bps (< 500 or > 10000) or 0 grace
    assert_eq!(
        h.vault.try_bond_sla_keeper(&k1, &pid, &10_000_000, &0, &2000),
        Err(Ok(VigilError::InvalidSlaConfig))
    );
    assert_eq!(
        h.vault.try_bond_sla_keeper(&k1, &pid, &10_000_000, &10, &100),
        Err(Ok(VigilError::InvalidSlaConfig))
    );
    // Valid bond, then second concurrent bond rejected
    h.vault.bond_sla_keeper(&k1, &pid, &10_000_000, &10, &2000);
    assert_eq!(
        h.vault.try_bond_sla_keeper(&k2, &pid, &10_000_000, &10, &2000),
        Err(Ok(VigilError::SlaAlreadyActive))
    );
}

#[test]
fn test_27_v3_perpetual_endowment_runway_calculation_and_health_oracle() {
    let h = setup();
    // default_register has interval=1_000, max_bounty=5_000_000 -> budget=50_000_000 gives 10 guaranteed bumps = 10_000 ledgers
    let pid = default_register(&h, 100, 50_000_000);
    let rw = h.vault.compute_endowment_runway(&pid);
    assert_eq!(rw.guaranteed_bumps_min, 10);
    assert_eq!(rw.guaranteed_ledgers_min, 10_000);
    assert_eq!(rw.estimated_days_min, 0);
    assert!(rw.is_healthy);

    // Paused policy reports unhealthy (fail-closed for VigilGuardAccount!)
    h.vault.pause_policy(&pid);
    assert!(!h.vault.is_policy_healthy(&pid));
    // Non-existent policy reports unhealthy
    assert!(!h.vault.is_policy_healthy(&999));
}

#[test]
fn test_28_v3_attack_non_sla_keeper_cannot_unbond() {
    let h = setup();
    let k1 = Address::generate(&h.env);
    let thief = Address::generate(&h.env);
    StellarAssetClient::new(&h.env, &h.token_id).mint(&k1, &20_000_000);
    let pid = default_register(&h, 200, 20_000_000);
    h.vault.bond_sla_keeper(&k1, &pid, &20_000_000, &20, &2000);

    assert_eq!(
        h.vault.try_unbond_sla_keeper(&thief, &pid),
        Err(Ok(VigilError::NotSlaKeeper))
    );
}

#[test]
fn test_29_v3_full_100pct_slash_deactivates_sla_and_maintains_zero_drift() {
    let h = setup();
    let k1 = Address::generate(&h.env);
    let rescuer = Address::generate(&h.env);
    StellarAssetClient::new(&h.env, &h.token_id).mint(&k1, &20_000_000);
    let pid = default_register(&h, 10, 20_000_000);
    h.vault.bond_sla_keeper(&k1, &pid, &20_000_000, &5, &10_000); // 100% slash

    h.env.ledger().with_mut(|li| li.sequence_number += 20);
    let rec = h.vault.execute_bump_and_slash_sla(&pid, &rescuer);
    assert_eq!(rec.total_slashed, 20_000_000);
    assert!(!h.vault.get_sla_contract(&pid).active);
    assert_eq!(h.vault.get_sla_contract(&pid).stake_stroops, 0);
    assert!(h.vault.audit_solvency(&h.token_id).is_solvent);
}
