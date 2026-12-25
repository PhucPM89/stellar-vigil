#![cfg(test)]

use super::*;
use soroban_sdk::{
    contract, contractimpl,
    testutils::{Address as _, Ledger},
    token::StellarAssetClient,
    Address, BytesN, Env, String, Symbol,
};

/// Mock immutable DeFi target storing a critical Persistent storage key (pool reserve)
#[contract]
struct MockImmutablePool;

#[contractimpl]
impl MockImmutablePool {
    pub fn init_reserve(env: Env, reserve: i128) {
        env.storage()
            .persistent()
            .set(&Symbol::new(&env, "RESERVE"), &reserve);
    }

    /// Liveness probe touching BOTH contract instance AND persistent reserve key!
    pub fn probe_reserve(env: Env) -> i128 {
        env.storage()
            .persistent()
            .get(&Symbol::new(&env, "RESERVE"))
            .expect("persistent reserve archived or missing")
    }
}

#[test]
fn test_01_zero_oracle_post_expiry_liveness_probe_pays_keeper_and_blocks_frontrun() {
    let env = Env::default();
    env.mock_all_auths();
    let oracle_id = env.register(VigilSurvivalOracle, ());
    let client = VigilSurvivalOracleClient::new(&env, &oracle_id);

    let pool_id = env.register(MockImmutablePool, ());
    MockImmutablePoolClient::new(&env, &pool_id).init_reserve(&1_000_000_000);

    let admin = Address::generate(&env);
    let token = env.register_stellar_asset_contract_v2(admin).address();
    let sponsor = Address::generate(&env);
    let keeper = Address::generate(&env);
    let frontrunner = Address::generate(&env);
    StellarAssetClient::new(&env, &token).mint(&sponsor, &500_000_000);

    let start_ledger = env.ledger().sequence();
    let unlock_ledger = start_ledger + 10;

    let bid = client.register_survival_bounty(
        &sponsor,
        &token,
        &pool_id,
        &Symbol::new(&env, "probe_reserve"),
        &String::from_str(&env, "Pool Persistent Reserve Survival"),
        &unlock_ledger,
        &30_000_000,
    );

    let salt = BytesN::from_array(&env, &[0x42u8; 32]);
    let commit = client.preview_keeper_commit(&bid, &keeper, &salt);
    client.commit_keeper_survival(&bid, &keeper, &commit);

    // 1. Premature claim BEFORE unlock_ledger MUST be rejected!
    assert_eq!(
        client.try_claim_survival_bounty(&bid, &keeper, &salt),
        Err(Ok(SurvivalError::ArchivalEpochNotReached))
    );

    // Advance past unlock_ledger -> keeper kept persistent key alive!
    env.ledger().with_mut(|l| l.sequence_number = unlock_ledger + 1);

    // 2. Front-runner without commit MUST be rejected!
    assert_eq!(
        client.try_claim_survival_bounty(&bid, &frontrunner, &salt),
        Err(Ok(SurvivalError::CommitRequired))
    );

    // 3. Honest keeper proves live persistent state survival via zero-oracle host probe!
    let paid = client.claim_survival_bounty(&bid, &keeper, &salt);
    assert_eq!(paid, 30_000_000);
    assert_eq!(token::Client::new(&env, &token).balance(&keeper), 30_000_000);

    // 4. Double claim MUST fail
    assert_eq!(
        client.try_claim_survival_bounty(&bid, &keeper, &salt),
        Err(Ok(SurvivalError::BountyAlreadyClaimed))
    );

    let sol = client.audit_solvency(&token);
    assert!(sol.is_solvent);
    assert_eq!(sol.live_balance, 0);
}
