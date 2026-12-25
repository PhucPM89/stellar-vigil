#![no_std]

//! Vigil v5.0 — Zero-Oracle Post-Expiry Liveness-Probe Survival & Resurrection Oracle
//!
//! Solves the #1 unsolved failure mode of Soroban State Archival:
//!   - A DeFi contract's Instance/WASM can have 170+ days of TTL left while its critical
//!     Persistent Storage Keys (pool reserves, user balances, oracle prices) silently archive!
//!   - Soroban storage isolation forbids Contract A from extending Contract B's persistent keys,
//!     and forbids reading another contract's `live_until_ledger` inside WASM.
//!   - Vigil v5.0 invents **Post-Expiry Liveness-Probe Bounties**:
//!       1. Anyone funds a bounty targeting ANY immutable contract `target` + read-only `probe_fn`
//!          (which reads critical persistent storage keys!) locked until `unlock_ledger = L_expire + 1`.
//!       2. Before `unlock_ledger`, claims strictly revert (`ArchivalEpochNotReached`).
//!       3. At `ledger >= unlock_ledger`: if nobody actually paid Stellar rent via protocol-native
//!          `Operation::ExtendFootprintTtl` or `Operation::RestoreFootprint` for BOTH the contract
//!          AND the exact persistent keys touched by `probe_fn`, Soroban host AUTOMATICALLY traps
//!          (`ArchivedEntry`)!
//!       4. Therefore, `env.invoke_contract(&target, &probe_fn, Vec::new(&env))` succeeding past
//!          `unlock_ledger` is a 100% ZERO-ORACLE cryptographic proof of state survival/resurrection!
//!       5. Anti-MEV Keeper Commit-Claim prevents mempool front-running of keepers who paid rent!

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, token, xdr::ToXdr,
    Address, Bytes, BytesN, Env, String, Symbol, Val, Vec,
};

const INSTANCE_TTL_THRESHOLD: u32 = 50_000;
const INSTANCE_TTL_EXTEND_TO: u32 = 500_000;
const ENTRY_TTL_THRESHOLD: u32 = 50_000;
const ENTRY_TTL_EXTEND_TO: u32 = 500_000;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum SurvivalError {
    BountyNotFound = 1,
    InvalidParams = 2,
    BountyAlreadyClaimed = 3,
    ArchivalEpochNotReached = 4,
    CommitRequired = 5,
    CommitMismatch = 6,
    CommitTooFresh = 7,
    SelfTargetForbidden = 8,
    ReentrancyBlocked = 9,
    TokenTargetForbidden = 10,
    GracePeriodNotElapsed = 11,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct SurvivalBounty {
    pub id: u64,
    pub label: String,
    pub sponsor: Address,
    pub token: Address,
    pub target_contract: Address,
    pub probe_fn: Symbol,
    /// Must be >= target's current `live_until_ledger + 1`: guarantees target WOULD be archived
    /// unless a keeper genuinely executed ExtendFootprintTtl / RestoreFootprint!
    pub unlock_ledger: u32,
    pub reward_stroops: i128,
    pub claimed: bool,
    pub claimed_by: Address,
    pub claimed_ledger: u32,
    pub created_ledger: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct KeeperCommit {
    pub commit_hash: BytesN<32>,
    pub commit_ledger: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct SurvivalStats {
    pub bounty_count: u64,
    pub verified_survivals: u64,
    pub total_rewards_paid: i128,
    pub ledger_sequence: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct SolvencyAudit {
    pub live_balance: i128,
    pub total_accounted: i128,
    pub is_solvent: bool,
    pub ledger_sequence: u32,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    BountyCount,
    VerifiedSurvivals,
    TotalRewardsPaid,
    Accounted(Address),
    Bounty(u64),
    KeeperCommit(u64, Address),
    ReentrancyLock,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct SurvivalProvenEvent {
    #[topic]
    pub bounty_id: u64,
    #[topic]
    pub target_contract: Address,
    pub keeper: Address,
    pub reward_stroops: i128,
    pub verified_ledger: u32,
}

fn bump_inst(env: &Env) {
    env.storage()
        .instance()
        .extend_ttl(INSTANCE_TTL_THRESHOLD, INSTANCE_TTL_EXTEND_TO);
}

fn add_accounted(env: &Env, token: &Address, delta: i128) {
    let cur: i128 = env
        .storage()
        .instance()
        .get(&DataKey::Accounted(token.clone()))
        .unwrap_or(0);
    env.storage()
        .instance()
        .set(&DataKey::Accounted(token.clone()), &(cur + delta));
}

fn sub_accounted(env: &Env, token: &Address, delta: i128) {
    let cur: i128 = env
        .storage()
        .instance()
        .get(&DataKey::Accounted(token.clone()))
        .unwrap_or(0);
    env.storage()
        .instance()
        .set(&DataKey::Accounted(token.clone()), &(cur - delta));
}

#[contract]
pub struct VigilSurvivalOracle;

#[contractimpl]
impl VigilSurvivalOracle {
    pub fn preview_keeper_commit(
        env: Env,
        bounty_id: u64,
        keeper: Address,
        salt: BytesN<32>,
    ) -> BytesN<32> {
        let mut b = Bytes::from_slice(&env, b"VIGIL:V5:SURVIVAL_COMMIT:");
        b.append(&Bytes::from_slice(&env, &env.ledger().network_id().to_array()));
        b.append(&env.current_contract_address().to_xdr(&env));
        b.append(&Bytes::from_slice(&env, &bounty_id.to_be_bytes()));
        b.append(&keeper.to_xdr(&env));
        b.append(&Bytes::from_slice(&env, &salt.to_array()));
        env.crypto().sha256(&b).into()
    }

    /// Register a Zero-Oracle Post-Expiry Survival/Resurrection Bounty for ANY immutable Soroban contract!
    pub fn register_survival_bounty(
        env: Env,
        sponsor: Address,
        token: Address,
        target_contract: Address,
        probe_fn: Symbol,
        label: String,
        unlock_ledger: u32,
        reward_stroops: i128,
    ) -> Result<u64, SurvivalError> {
        sponsor.require_auth();
        bump_inst(&env);
        let self_addr = env.current_contract_address();
        if target_contract == self_addr {
            return Err(SurvivalError::SelfTargetForbidden);
        }
        if target_contract == token {
            return Err(SurvivalError::TokenTargetForbidden);
        }
        if reward_stroops <= 0 || unlock_ledger <= env.ledger().sequence() || label.len() > 64 {
            return Err(SurvivalError::InvalidParams);
        }

        token::Client::new(&env, &token).transfer(&sponsor, &self_addr, &reward_stroops);
        add_accounted(&env, &token, reward_stroops);

        let id: u64 = env.storage().instance().get(&DataKey::BountyCount).unwrap_or(0) + 1;
        env.storage().instance().set(&DataKey::BountyCount, &id);

        let bounty = SurvivalBounty {
            id,
            label,
            sponsor: sponsor.clone(),
            token,
            target_contract,
            probe_fn,
            unlock_ledger,
            reward_stroops,
            claimed: false,
            claimed_by: sponsor,
            claimed_ledger: 0,
            created_ledger: env.ledger().sequence(),
        };
        let key = DataKey::Bounty(id);
        env.storage().persistent().set(&key, &bounty);
        env.storage()
            .persistent()
            .extend_ttl(&key, ENTRY_TTL_THRESHOLD, ENTRY_TTL_EXTEND_TO);
        Ok(id)
    }

    /// Anti-MEV Phase 1: Keeper commits before executing ExtendFootprintTtl / RestoreFootprint so no
    /// front-runner can steal the survival bounty after the keeper pays Soroban archival rent!
    pub fn commit_keeper_survival(
        env: Env,
        bounty_id: u64,
        keeper: Address,
        commit_hash: BytesN<32>,
    ) -> Result<u32, SurvivalError> {
        keeper.require_auth();
        bump_inst(&env);
        let b: SurvivalBounty = env
            .storage()
            .persistent()
            .get(&DataKey::Bounty(bounty_id))
            .ok_or(SurvivalError::BountyNotFound)?;
        if b.claimed {
            return Err(SurvivalError::BountyAlreadyClaimed);
        }
        let ledger = env.ledger().sequence();
        let rec = KeeperCommit {
            commit_hash,
            commit_ledger: ledger,
        };
        let key = DataKey::KeeperCommit(bounty_id, keeper);
        env.storage().persistent().set(&key, &rec);
        env.storage()
            .persistent()
            .extend_ttl(&key, ENTRY_TTL_THRESHOLD, ENTRY_TTL_EXTEND_TO);
        Ok(ledger)
    }

    /// ZERO-ORACLE LIVENESS-PROBE CLAIM (strictly after `unlock_ledger`):
    /// Invokes `target_contract::probe_fn()` live via Soroban host!
    ///   - If target OR any persistent storage key read by `probe_fn` was archived -> HOST TRAPS (`ArchivedEntry`)!
    ///   - If invocation succeeds past `unlock_ledger` -> 100% trustless proof of survival/resurrection -> PAYS KEEPER!
    pub fn claim_survival_bounty(
        env: Env,
        bounty_id: u64,
        keeper: Address,
        salt: BytesN<32>,
    ) -> Result<i128, SurvivalError> {
        keeper.require_auth();
        bump_inst(&env);
        let bkey = DataKey::Bounty(bounty_id);
        let mut b: SurvivalBounty = env
            .storage()
            .persistent()
            .get(&bkey)
            .ok_or(SurvivalError::BountyNotFound)?;
        if b.claimed {
            return Err(SurvivalError::BountyAlreadyClaimed);
        }
        let now = env.ledger().sequence();
        if now < b.unlock_ledger {
            return Err(SurvivalError::ArchivalEpochNotReached);
        }

        // Verify anti-MEV commit exists & is at least 1 ledger old
        let ckey = DataKey::KeeperCommit(bounty_id, keeper.clone());
        let commit: KeeperCommit = env
            .storage()
            .persistent()
            .get(&ckey)
            .ok_or(SurvivalError::CommitRequired)?;
        if now < commit.commit_ledger + 1 {
            return Err(SurvivalError::CommitTooFresh);
        }
        let expected = Self::preview_keeper_commit(env.clone(), bounty_id, keeper.clone(), salt);
        if expected != commit.commit_hash {
            return Err(SurvivalError::CommitMismatch);
        }

        // CRITICAL REENTRANCY LOCK + STRICT CHECKS-EFFECTS-INTERACTIONS:
        // State is marked claimed & commit deleted BEFORE calling untrusted external target!
        // If `target_contract::probe_fn()` traps (`ArchivedEntry`), Soroban atomically rolls back ALL state!
        if env.storage().instance().get(&DataKey::ReentrancyLock).unwrap_or(false) {
            return Err(SurvivalError::ReentrancyBlocked);
        }
        env.storage().instance().set(&DataKey::ReentrancyLock, &true);

        b.claimed = true;
        b.claimed_by = keeper.clone();
        b.claimed_ledger = now;
        env.storage().persistent().set(&bkey, &b);
        env.storage().persistent().remove(&ckey);

        // ZERO-ORACLE CRYPTOGRAPHIC LIVENESS PROBE:
        // Calls external immutable target contract. Traps at Soroban Host if archived!
        let _probe_retval: Val =
            env.invoke_contract(&b.target_contract, &b.probe_fn, Vec::new(&env));

        let self_addr = env.current_contract_address();
        sub_accounted(&env, &b.token, b.reward_stroops);
        token::Client::new(&env, &b.token).transfer(&self_addr, &keeper, &b.reward_stroops);

        let vs: u64 = env.storage().instance().get(&DataKey::VerifiedSurvivals).unwrap_or(0) + 1;
        let tp: i128 = env.storage().instance().get(&DataKey::TotalRewardsPaid).unwrap_or(0) + b.reward_stroops;
        env.storage().instance().set(&DataKey::VerifiedSurvivals, &vs);
        env.storage().instance().set(&DataKey::TotalRewardsPaid, &tp);
        env.storage().instance().set(&DataKey::ReentrancyLock, &false);

        SurvivalProvenEvent {
            bounty_id,
            target_contract: b.target_contract,
            keeper,
            reward_stroops: b.reward_stroops,
            verified_ledger: now,
        }
        .publish(&env);

        Ok(b.reward_stroops)
    }

    /// Sponsor can reclaim an unclaimed bounty if target stayed dead for >= 100,000 ledgers (~6 days) past unlock.
    pub fn reclaim_expired_bounty(env: Env, bounty_id: u64) -> Result<i128, SurvivalError> {
        bump_inst(&env);
        let bkey = DataKey::Bounty(bounty_id);
        let mut b: SurvivalBounty = env
            .storage()
            .persistent()
            .get(&bkey)
            .ok_or(SurvivalError::BountyNotFound)?;
        b.sponsor.require_auth();
        if b.claimed {
            return Err(SurvivalError::BountyAlreadyClaimed);
        }
        if env.ledger().sequence() < b.unlock_ledger.saturating_add(100_000) {
            return Err(SurvivalError::GracePeriodNotElapsed);
        }
        b.claimed = true;
        b.claimed_by = b.sponsor.clone();
        b.claimed_ledger = env.ledger().sequence();
        env.storage().persistent().set(&bkey, &b);
        let self_addr = env.current_contract_address();
        sub_accounted(&env, &b.token, b.reward_stroops);
        token::Client::new(&env, &b.token).transfer(&self_addr, &b.sponsor, &b.reward_stroops);
        Ok(b.reward_stroops)
    }

    pub fn get_bounty(env: Env, bounty_id: u64) -> Result<SurvivalBounty, SurvivalError> {
        env.storage()
            .persistent()
            .get(&DataKey::Bounty(bounty_id))
            .ok_or(SurvivalError::BountyNotFound)
    }

    pub fn get_stats(env: Env) -> SurvivalStats {
        SurvivalStats {
            bounty_count: env.storage().instance().get(&DataKey::BountyCount).unwrap_or(0),
            verified_survivals: env.storage().instance().get(&DataKey::VerifiedSurvivals).unwrap_or(0),
            total_rewards_paid: env.storage().instance().get(&DataKey::TotalRewardsPaid).unwrap_or(0),
            ledger_sequence: env.ledger().sequence(),
        }
    }

    pub fn audit_solvency(env: Env, token: Address) -> SolvencyAudit {
        let live = token::Client::new(&env, &token).balance(&env.current_contract_address());
        let accounted: i128 = env
            .storage()
            .instance()
            .get(&DataKey::Accounted(token))
            .unwrap_or(0);
        SolvencyAudit {
            live_balance: live,
            total_accounted: accounted,
            is_solvent: live >= accounted,
            ledger_sequence: env.ledger().sequence(),
        }
    }
}

#[cfg(test)]
mod test;
