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

    // Owner withdraws 4M; attempting to over-withdraw 12M must fail
    assert_eq!(h.vault.withdraw_budget(&pid, &4_000_000), 11_000_000);
    let over = h.vault.try_withdraw_budget(&pid, &12_000_000);
    assert_eq!(over, Err(Ok(VigilError::InsufficientBudget)));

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
