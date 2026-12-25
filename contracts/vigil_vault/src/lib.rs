#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, token, vec, Address, Env,
    String, Vec,
};

#[cfg(test)]
mod test;

const INSTANCE_TTL_THRESHOLD: u32 = 50_000;
const INSTANCE_TTL_EXTEND_TO: u32 = 500_000;
const POLICY_TTL_THRESHOLD: u32 = 50_000;
const POLICY_TTL_EXTEND_TO: u32 = 500_000;
const MAX_LABEL_LEN: u32 = 64;
const MAX_GRAPH_TARGETS: u32 = 16;
const MAX_SWEEP_BATCH: u32 = 16;
const SHARE_SCALE: i128 = 1_000_000;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum VigilError {
    PolicyNotFound = 1,
    PolicyPaused = 2,
    InvalidDeposit = 3,
    InvalidBountyRange = 4,
    InvalidInterval = 5,
    InvalidExtensionBounds = 6,
    InvalidTarget = 7,
    LabelTooLong = 8,
    InsufficientBudget = 9,
    TooEarlyToBump = 10,
    BumpLimitReached = 11,
    KeeperCannotBeTarget = 12,
    Overflow = 13,
    PolicyAlreadyPaused = 14,
    PolicyNotPaused = 15,
    SolvencyViolation = 16,
    EmptyTargets = 17,
    TooManyTargets = 18,
    DuplicateTarget = 19,
    TargetNotInGraph = 20,
    CannotRemoveLastTarget = 21,
    EmptyBatch = 22,
    BatchTooLarge = 23,
    DuplicateBatchPolicy = 24,
    InsufficientShares = 25,
    ZeroSharesMinted = 26,
    CannotDrainCommunityFunds = 27,
    SlaAlreadyActive = 28,
    SlaNotFound = 29,
    InvalidSlaConfig = 30,
    SlaNotBreachedYet = 31,
    CannotUnbondWhileOverdue = 32,
    NotSlaKeeper = 33,
    RescuerCannotBeNegligentKeeper = 34,
}

#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum TtlScope {
    InstanceAndCode = 0,
    InstanceOnly = 1,
    CodeOnly = 2,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Policy {
    pub id: u64,
    pub owner: Address,
    /// Primary root target contract (always equals `targets.get(0)`).
    pub target: Address,
    /// Full atomic dependency-graph target list (1..=16 unique contracts extended together).
    pub targets: Vec<Address>,
    pub token: Address,
    pub label: String,
    pub scope: TtlScope,
    pub extend_to: u32,
    pub min_extension: u32,
    pub max_extension: u32,
    pub interval_ledgers: u32,
    pub min_bounty: i128,
    pub max_bounty: i128,
    pub ramp_ledgers: u32,
    pub max_bumps: u32,
    pub budget: i128,
    pub total_shares: i128,
    pub sponsor_count: u32,
    pub total_paid: i128,
    pub bump_count: u32,
    pub created_ledger: u32,
    pub last_bumped_ledger: u32,
    pub next_eligible_ledger: u32,
    pub paused: bool,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct BountyQuote {
    pub policy_id: u64,
    pub current_ledger: u32,
    pub next_eligible_ledger: u32,
    pub is_eligible: bool,
    pub overdue_ledgers: u32,
    pub current_bounty: i128,
    pub budget_remaining: i128,
    pub target_count: u32,
    pub paused: bool,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct BumpReceipt {
    pub policy_id: u64,
    pub target: Address,
    pub targets_extended: u32,
    pub keeper: Address,
    pub executed_ledger: u32,
    pub overdue_ledgers: u32,
    pub bounty_paid: i128,
    pub budget_remaining: i128,
    pub next_eligible_ledger: u32,
    pub bump_count: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct SponsorPosition {
    pub policy_id: u64,
    pub sponsor: Address,
    pub shares: i128,
    pub total_shares: i128,
    pub redeemable_stroops: i128,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct SolvencyAudit {
    pub token: Address,
    pub live_balance: i128,
    pub total_accounted: i128,
    pub unattributed_surplus: i128,
    pub is_solvent: bool,
    pub ledger_sequence: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct SlaContract {
    pub policy_id: u64,
    pub keeper: Address,
    pub token: Address,
    pub stake_stroops: i128,
    pub sla_grace_ledgers: u32,
    pub slash_bps: u32,
    pub active: bool,
    pub slashes_suffered: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct SlaSlashReceipt {
    pub policy_id: u64,
    pub negligent_keeper: Address,
    pub rescuer: Address,
    pub total_slashed: i128,
    pub rescuer_bonus: i128,
    pub protocol_refill: i128,
    pub normal_bounty: i128,
    pub targets_extended: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct EndowmentRunway {
    pub policy_id: u64,
    pub budget_stroops: i128,
    pub guaranteed_bumps_min: u64,
    pub guaranteed_ledgers_min: u64,
    pub estimated_days_min: u64,
    pub is_healthy: bool,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct VaultStats {
    pub policy_count: u64,
    pub total_bumps_executed: u64,
    pub total_targets_extended: u64,
    pub total_bounties_paid_stroops: i128,
    pub total_sla_slashes: u64,
    pub total_sla_slashed_stroops: i128,
    pub ledger_sequence: u32,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    NextPolicyId,
    Policy(u64),
    SponsorShares(u64, Address),
    TotalAccounted(Address),
    TotalBumps,
    TotalTargetsExtended,
    TotalPaidGlobal,
    Sla(u64),
    TotalSlaSlashes,
    TotalSlaSlashedStroops,
}

#[contractevent(topics = ["vigil", "policy_created"])]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PolicyCreatedEvent {
    #[topic]
    pub policy_id: u64,
    pub owner: Address,
    pub target: Address,
    pub target_count: u32,
    pub deposit: i128,
    pub next_eligible_ledger: u32,
}

#[contractevent(topics = ["vigil", "ttl_bumped"])]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct TtlBumpedEvent {
    #[topic]
    pub policy_id: u64,
    pub target: Address,
    pub targets_extended: u32,
    pub keeper: Address,
    pub executed_ledger: u32,
    pub overdue_ledgers: u32,
    pub bounty_paid: i128,
    pub next_eligible_ledger: u32,
}

#[contractevent(topics = ["vigil", "sponsor_updated"])]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct SponsorUpdatedEvent {
    #[topic]
    pub policy_id: u64,
    pub sponsor: Address,
    pub delta_stroops: i128,
    pub delta_shares: i128,
    pub new_budget: i128,
}

#[contract]
pub struct VigilVault;

#[contractimpl]
impl VigilVault {
    /// Register a single-contract autonomous State Archival Keep-Alive policy.
    #[allow(clippy::too_many_arguments)]
    pub fn register_policy(
        env: Env,
        owner: Address,
        target: Address,
        token: Address,
        label: String,
        scope: TtlScope,
        extend_to: u32,
        min_extension: u32,
        max_extension: u32,
        interval_ledgers: u32,
        min_bounty: i128,
        max_bounty: i128,
        ramp_ledgers: u32,
        max_bumps: u32,
        initial_delay_ledgers: u32,
        initial_deposit: i128,
    ) -> Result<u64, VigilError> {
        let targets = vec![&env, target];
        Self::register_graph_policy(
            env,
            owner,
            targets,
            token,
            label,
            scope,
            extend_to,
            min_extension,
            max_extension,
            interval_ledgers,
            min_bounty,
            max_bounty,
            ramp_ledgers,
            max_bumps,
            initial_delay_ledgers,
            initial_deposit,
        )
    }

    /// Register an atomic multi-contract Dependency-Graph Keep-Alive policy (1..=16 contracts).
    /// When a keeper bumps this policy, EVERY contract in the protocol DAG (Router, Factory,
    /// Oracle, Backstop, Tokens) is extended atomically in ONE Stellar Protocol 30 V2 TX.
    #[allow(clippy::too_many_arguments)]
    pub fn register_graph_policy(
        env: Env,
        owner: Address,
        targets: Vec<Address>,
        token: Address,
        label: String,
        scope: TtlScope,
        extend_to: u32,
        min_extension: u32,
        max_extension: u32,
        interval_ledgers: u32,
        min_bounty: i128,
        max_bounty: i128,
        ramp_ledgers: u32,
        max_bumps: u32,
        initial_delay_ledgers: u32,
        initial_deposit: i128,
    ) -> Result<u64, VigilError> {
        owner.require_auth();

        let target_count = targets.len();
        if target_count == 0 {
            return Err(VigilError::EmptyTargets);
        }
        if target_count > MAX_GRAPH_TARGETS {
            return Err(VigilError::TooManyTargets);
        }
        Self::validate_targets(&env, &targets)?;

        if label.len() > MAX_LABEL_LEN {
            return Err(VigilError::LabelTooLong);
        }
        if initial_deposit <= 0 {
            return Err(VigilError::InvalidDeposit);
        }
        if min_bounty <= 0 || max_bounty < min_bounty {
            return Err(VigilError::InvalidBountyRange);
        }
        if interval_ledgers == 0 {
            return Err(VigilError::InvalidInterval);
        }
        if extend_to == 0 || max_extension == 0 || min_extension > max_extension {
            return Err(VigilError::InvalidExtensionBounds);
        }

        let current_ledger = env.ledger().sequence();
        let next_eligible = current_ledger
            .checked_add(initial_delay_ledgers)
            .ok_or(VigilError::Overflow)?;

        let policy_id: u64 = env
            .storage()
            .instance()
            .get(&DataKey::NextPolicyId)
            .unwrap_or(0u64)
            .checked_add(1)
            .ok_or(VigilError::Overflow)?;

        let initial_shares = initial_deposit
            .checked_mul(SHARE_SCALE)
            .ok_or(VigilError::Overflow)?;

        let root_target = targets.get(0).ok_or(VigilError::EmptyTargets)?;

        let policy = Policy {
            id: policy_id,
            owner: owner.clone(),
            target: root_target.clone(),
            targets,
            token: token.clone(),
            label,
            scope,
            extend_to,
            min_extension,
            max_extension,
            interval_ledgers,
            min_bounty,
            max_bounty,
            ramp_ledgers,
            max_bumps,
            budget: initial_deposit,
            total_shares: initial_shares,
            sponsor_count: 1,
            total_paid: 0,
            bump_count: 0,
            created_ledger: current_ledger,
            last_bumped_ledger: 0,
            next_eligible_ledger: next_eligible,
            paused: false,
        };

        // Transfer initial rent reserve from owner into VigilVault
        let token_client = token::Client::new(&env, &token);
        token_client.transfer(&owner, &env.current_contract_address(), &initial_deposit);

        // Update accounted liabilities
        let accounted = Self::get_total_accounted(&env, &token);
        let new_accounted = accounted
            .checked_add(initial_deposit)
            .ok_or(VigilError::Overflow)?;
        env.storage()
            .instance()
            .set(&DataKey::TotalAccounted(token.clone()), &new_accounted);
        env.storage()
            .instance()
            .set(&DataKey::NextPolicyId, &policy_id);

        Self::save_policy(&env, &policy);
        Self::save_sponsor_shares(&env, policy_id, &owner, initial_shares);
        Self::extend_self_ttl(&env);

        PolicyCreatedEvent {
            policy_id,
            owner,
            target: root_target,
            target_count,
            deposit: initial_deposit,
            next_eligible_ledger: next_eligible,
        }
        .publish(&env);

        Ok(policy_id)
    }

    /// Permissionless keeper entrypoint.
    /// Enforces hard ledger-schedule cooldown, atomically extends EVERY contract in `policy.targets`
    /// via Stellar Protocol 30 `extend_ttl_with_limits` V2, and pays the Reverse-Dutch-Auction bounty.
    pub fn execute_bump(
        env: Env,
        policy_id: u64,
        keeper: Address,
    ) -> Result<BumpReceipt, VigilError> {
        keeper.require_auth();
        Self::execute_bump_internal(&env, policy_id, &keeper)
    }

    /// Permissionless multi-protocol atomic keeper sweep: extends up to 16 overdue policies
    /// (and all contracts in their DAGs) in ONE single Soroban transaction, amortizing L1 base fees.
    pub fn execute_sweep_batch(
        env: Env,
        policy_ids: Vec<u64>,
        keeper: Address,
    ) -> Result<Vec<BumpReceipt>, VigilError> {
        keeper.require_auth();

        let count = policy_ids.len();
        if count == 0 {
            return Err(VigilError::EmptyBatch);
        }
        if count > MAX_SWEEP_BATCH {
            return Err(VigilError::BatchTooLarge);
        }

        // Prevent duplicate policy_id entries in the same batch
        for i in 0..count {
            let pid_i = policy_ids.get(i).ok_or(VigilError::EmptyBatch)?;
            for j in (i + 1)..count {
                let pid_j = policy_ids.get(j).ok_or(VigilError::EmptyBatch)?;
                if pid_i == pid_j {
                    return Err(VigilError::DuplicateBatchPolicy);
                }
            }
        }

        let mut receipts: Vec<BumpReceipt> = Vec::new(&env);
        for i in 0..count {
            let pid = policy_ids.get(i).ok_or(VigilError::EmptyBatch)?;
            let r = Self::execute_bump_internal(&env, pid, &keeper)?;
            receipts.push_back(r);
        }
        Ok(receipts)
    }

    /// Permissionless Public-Good Co-Sponsorship (ERC-4626 share accounting).
    /// Any user, LP, or DAO can co-fund keep-alive rent for a critical protocol without trusting
    /// the policy owner; sponsors can redeem their exact pro-rata unused XLM share at any time.
    pub fn sponsor_policy(
        env: Env,
        policy_id: u64,
        sponsor: Address,
        amount: i128,
    ) -> Result<SponsorPosition, VigilError> {
        sponsor.require_auth();
        if amount <= 0 {
            return Err(VigilError::InvalidDeposit);
        }

        let mut policy = Self::load_policy(&env, policy_id)?;
        let minted_shares = if policy.total_shares == 0 || policy.budget == 0 {
            amount
                .checked_mul(SHARE_SCALE)
                .ok_or(VigilError::Overflow)?
        } else {
            let num = amount
                .checked_mul(policy.total_shares)
                .ok_or(VigilError::Overflow)?;
            let s = num / policy.budget;
            if s <= 0 {
                return Err(VigilError::ZeroSharesMinted);
            }
            s
        };

        let prev_shares = Self::load_sponsor_shares(&env, policy_id, &sponsor);
        let new_sponsor_shares = prev_shares
            .checked_add(minted_shares)
            .ok_or(VigilError::Overflow)?;
        if prev_shares == 0 {
            policy.sponsor_count = policy
                .sponsor_count
                .checked_add(1)
                .ok_or(VigilError::Overflow)?;
        }

        let token_client = token::Client::new(&env, &policy.token);
        token_client.transfer(&sponsor, &env.current_contract_address(), &amount);

        policy.budget = policy
            .budget
            .checked_add(amount)
            .ok_or(VigilError::Overflow)?;
        policy.total_shares = policy
            .total_shares
            .checked_add(minted_shares)
            .ok_or(VigilError::Overflow)?;

        let accounted = Self::get_total_accounted(&env, &policy.token);
        let new_accounted = accounted.checked_add(amount).ok_or(VigilError::Overflow)?;
        env.storage()
            .instance()
            .set(&DataKey::TotalAccounted(policy.token.clone()), &new_accounted);

        Self::save_policy(&env, &policy);
        Self::save_sponsor_shares(&env, policy_id, &sponsor, new_sponsor_shares);
        Self::extend_self_ttl(&env);

        SponsorUpdatedEvent {
            policy_id,
            sponsor: sponsor.clone(),
            delta_stroops: amount,
            delta_shares: minted_shares,
            new_budget: policy.budget,
        }
        .publish(&env);

        let redeemable = Self::compute_redeemable(new_sponsor_shares, policy.total_shares, policy.budget)?;
        Ok(SponsorPosition {
            policy_id,
            sponsor,
            shares: new_sponsor_shares,
            total_shares: policy.total_shares,
            redeemable_stroops: redeemable,
        })
    }

    /// Backwards-compatible alias for `sponsor_policy`.
    pub fn top_up_policy(
        env: Env,
        policy_id: u64,
        funder: Address,
        amount: i128,
    ) -> Result<i128, VigilError> {
        Self::sponsor_policy(env.clone(), policy_id, funder, amount)?;
        Ok(Self::load_policy(&env, policy_id)?.budget)
    }

    /// Pro-rata withdrawal for any co-sponsor. Burns `shares` and transfers the exact
    /// floor-rounded proportional unused XLM back to `sponsor`, preserving 0-stroop solvency.
    pub fn withdraw_sponsor(
        env: Env,
        policy_id: u64,
        sponsor: Address,
        shares: i128,
    ) -> Result<i128, VigilError> {
        sponsor.require_auth();
        if shares <= 0 {
            return Err(VigilError::InvalidDeposit);
        }

        let mut policy = Self::load_policy(&env, policy_id)?;
        let current_shares = Self::load_sponsor_shares(&env, policy_id, &sponsor);
        if current_shares < shares || policy.total_shares < shares {
            return Err(VigilError::InsufficientShares);
        }

        let payout = Self::compute_redeemable(shares, policy.total_shares, policy.budget)?;
        if payout <= 0 || policy.budget < payout {
            return Err(VigilError::InsufficientBudget);
        }

        let remaining_shares = current_shares
            .checked_sub(shares)
            .ok_or(VigilError::InsufficientShares)?;
        if remaining_shares == 0 && policy.sponsor_count > 0 {
            policy.sponsor_count -= 1;
        }

        policy.budget = policy
            .budget
            .checked_sub(payout)
            .ok_or(VigilError::InsufficientBudget)?;
        policy.total_shares = policy
            .total_shares
            .checked_sub(shares)
            .ok_or(VigilError::InsufficientShares)?;

        let accounted = Self::get_total_accounted(&env, &policy.token);
        let new_accounted = accounted
            .checked_sub(payout)
            .ok_or(VigilError::SolvencyViolation)?;
        env.storage()
            .instance()
            .set(&DataKey::TotalAccounted(policy.token.clone()), &new_accounted);

        Self::save_policy(&env, &policy);
        Self::save_sponsor_shares(&env, policy_id, &sponsor, remaining_shares);

        let token_client = token::Client::new(&env, &policy.token);
        token_client.transfer(&env.current_contract_address(), &sponsor, &payout);

        SponsorUpdatedEvent {
            policy_id,
            sponsor,
            delta_stroops: -payout,
            delta_shares: -shares,
            new_budget: policy.budget,
        }
        .publish(&env);

        Ok(payout)
    }

    /// Owner withdrawal capped strictly to the owner's own proportional sponsor equity —
    /// mathematically preventing an owner from ever draining community co-sponsors' funds.
    pub fn withdraw_budget(
        env: Env,
        policy_id: u64,
        amount: i128,
    ) -> Result<i128, VigilError> {
        if amount <= 0 {
            return Err(VigilError::InvalidDeposit);
        }
        let mut policy = Self::load_policy(&env, policy_id)?;
        policy.owner.require_auth();

        let owner_shares = Self::load_sponsor_shares(&env, policy_id, &policy.owner);
        let owner_max = Self::compute_redeemable(owner_shares, policy.total_shares, policy.budget)?;
        if amount > owner_max {
            return Err(VigilError::CannotDrainCommunityFunds);
        }
        if policy.budget < amount {
            return Err(VigilError::InsufficientBudget);
        }

        // Ceiling-divide shares to burn so rounding strictly protects remaining community sponsors
        let shares_to_burn = if amount == owner_max {
            owner_shares
        } else {
            let num = amount
                .checked_mul(policy.total_shares)
                .ok_or(VigilError::Overflow)?;
            let ceil_shares = num
                .checked_add(policy.budget - 1)
                .ok_or(VigilError::Overflow)?
                / policy.budget;
            if ceil_shares > owner_shares {
                owner_shares
            } else {
                ceil_shares
            }
        };

        let new_owner_shares = owner_shares
            .checked_sub(shares_to_burn)
            .ok_or(VigilError::InsufficientShares)?;
        if new_owner_shares == 0 && owner_shares > 0 && policy.sponsor_count > 0 {
            policy.sponsor_count -= 1;
        }

        policy.budget = policy
            .budget
            .checked_sub(amount)
            .ok_or(VigilError::InsufficientBudget)?;
        policy.total_shares = policy
            .total_shares
            .checked_sub(shares_to_burn)
            .ok_or(VigilError::InsufficientShares)?;

        let accounted = Self::get_total_accounted(&env, &policy.token);
        let new_accounted = accounted
            .checked_sub(amount)
            .ok_or(VigilError::SolvencyViolation)?;
        env.storage()
            .instance()
            .set(&DataKey::TotalAccounted(policy.token.clone()), &new_accounted);

        Self::save_policy(&env, &policy);
        Self::save_sponsor_shares(&env, policy_id, &policy.owner, new_owner_shares);

        let token_client = token::Client::new(&env, &policy.token);
        token_client.transfer(&env.current_contract_address(), &policy.owner, &amount);

        SponsorUpdatedEvent {
            policy_id,
            sponsor: policy.owner,
            delta_stroops: -amount,
            delta_shares: -shares_to_burn,
            new_budget: policy.budget,
        }
        .publish(&env);

        Ok(policy.budget)
    }

    /// Owner dynamically adds a discovered dependency contract to an existing DAG policy.
    pub fn add_graph_target(
        env: Env,
        policy_id: u64,
        new_target: Address,
    ) -> Result<u32, VigilError> {
        let mut policy = Self::load_policy(&env, policy_id)?;
        policy.owner.require_auth();

        if new_target == env.current_contract_address() {
            return Err(VigilError::InvalidTarget);
        }
        if policy.targets.len() >= MAX_GRAPH_TARGETS {
            return Err(VigilError::TooManyTargets);
        }
        for i in 0..policy.targets.len() {
            if policy.targets.get(i) == Some(new_target.clone()) {
                return Err(VigilError::DuplicateTarget);
            }
        }
        policy.targets.push_back(new_target);
        Self::save_policy(&env, &policy);
        Ok(policy.targets.len())
    }

    /// Owner removes a retired dependency contract from a DAG policy (cannot remove last target).
    pub fn remove_graph_target(
        env: Env,
        policy_id: u64,
        target: Address,
    ) -> Result<u32, VigilError> {
        let mut policy = Self::load_policy(&env, policy_id)?;
        policy.owner.require_auth();

        if policy.targets.len() <= 1 {
            return Err(VigilError::CannotRemoveLastTarget);
        }
        let mut updated: Vec<Address> = Vec::new(&env);
        let mut found = false;
        for i in 0..policy.targets.len() {
            let item = policy.targets.get(i).ok_or(VigilError::TargetNotInGraph)?;
            if item == target {
                found = true;
            } else {
                updated.push_back(item);
            }
        }
        if !found {
            return Err(VigilError::TargetNotInGraph);
        }
        policy.target = updated.get(0).ok_or(VigilError::EmptyTargets)?;
        policy.targets = updated;
        Self::save_policy(&env, &policy);
        Ok(policy.targets.len())
    }

    pub fn pause_policy(env: Env, policy_id: u64) -> Result<(), VigilError> {
        let mut policy = Self::load_policy(&env, policy_id)?;
        policy.owner.require_auth();
        if policy.paused {
            return Err(VigilError::PolicyAlreadyPaused);
        }
        policy.paused = true;
        Self::save_policy(&env, &policy);
        Ok(())
    }

    pub fn resume_policy(env: Env, policy_id: u64) -> Result<(), VigilError> {
        let mut policy = Self::load_policy(&env, policy_id)?;
        policy.owner.require_auth();
        if !policy.paused {
            return Err(VigilError::PolicyNotPaused);
        }
        policy.paused = false;
        Self::save_policy(&env, &policy);
        Ok(())
    }

    pub fn update_auction_params(
        env: Env,
        policy_id: u64,
        interval_ledgers: u32,
        min_bounty: i128,
        max_bounty: i128,
        ramp_ledgers: u32,
    ) -> Result<(), VigilError> {
        let mut policy = Self::load_policy(&env, policy_id)?;
        policy.owner.require_auth();
        if interval_ledgers == 0 {
            return Err(VigilError::InvalidInterval);
        }
        if min_bounty <= 0 || max_bounty < min_bounty {
            return Err(VigilError::InvalidBountyRange);
        }
        policy.interval_ledgers = interval_ledgers;
        policy.min_bounty = min_bounty;
        policy.max_bounty = max_bounty;
        policy.ramp_ledgers = ramp_ledgers;
        Self::save_policy(&env, &policy);
        Ok(())
    }

    /// Read-only Reverse-Dutch-Auction quote for keepers and dashboards.
    pub fn quote_bounty(env: Env, policy_id: u64) -> Result<BountyQuote, VigilError> {
        let policy = Self::load_policy(&env, policy_id)?;
        let current_ledger = env.ledger().sequence();
        let is_eligible = !policy.paused && current_ledger >= policy.next_eligible_ledger;
        let overdue_ledgers = current_ledger.saturating_sub(policy.next_eligible_ledger);
        let current_bounty = if is_eligible {
            Self::compute_auction_bounty(
                policy.min_bounty,
                policy.max_bounty,
                overdue_ledgers,
                policy.ramp_ledgers,
            )?
        } else {
            0
        };
        Ok(BountyQuote {
            policy_id,
            current_ledger,
            next_eligible_ledger: policy.next_eligible_ledger,
            is_eligible,
            overdue_ledgers,
            current_bounty,
            budget_remaining: policy.budget,
            target_count: policy.targets.len(),
            paused: policy.paused,
        })
    }

    pub fn get_sponsor_position(
        env: Env,
        policy_id: u64,
        sponsor: Address,
    ) -> Result<SponsorPosition, VigilError> {
        let policy = Self::load_policy(&env, policy_id)?;
        let shares = Self::load_sponsor_shares(&env, policy_id, &sponsor);
        let redeemable = Self::compute_redeemable(shares, policy.total_shares, policy.budget)?;
        Ok(SponsorPosition {
            policy_id,
            sponsor,
            shares,
            total_shares: policy.total_shares,
            redeemable_stroops: redeemable,
        })
    }

    pub fn get_policy(env: Env, policy_id: u64) -> Result<Policy, VigilError> {
        Self::load_policy(&env, policy_id)
    }

    pub fn get_stats(env: Env) -> VaultStats {
        VaultStats {
            policy_count: env
                .storage()
                .instance()
                .get(&DataKey::NextPolicyId)
                .unwrap_or(0u64),
            total_bumps_executed: env
                .storage()
                .instance()
                .get(&DataKey::TotalBumps)
                .unwrap_or(0u64),
            total_targets_extended: env
                .storage()
                .instance()
                .get(&DataKey::TotalTargetsExtended)
                .unwrap_or(0u64),
            total_bounties_paid_stroops: env
                .storage()
                .instance()
                .get(&DataKey::TotalPaidGlobal)
                .unwrap_or(0i128),
            total_sla_slashes: env
                .storage()
                .instance()
                .get(&DataKey::TotalSlaSlashes)
                .unwrap_or(0u64),
            total_sla_slashed_stroops: env
                .storage()
                .instance()
                .get(&DataKey::TotalSlaSlashedStroops)
                .unwrap_or(0i128),
            ledger_sequence: env.ledger().sequence(),
        }
    }

    // =========================================================================
    // VIGIL v3.0 — BONDED SLA WATCHTOWER SLASHING & PERPETUAL ENDOWMENT RUNWAY
    // =========================================================================

    /// Bond keeper collateral to underwrite a policy's liveness SLA (`sla_grace_ledgers`, `slash_bps`).
    /// If the bonded keeper ever sleeps past `next_eligible_ledger + sla_grace_ledgers`, ANY rival
    /// watchtower can execute `execute_bump_and_slash_sla`, rescuing the target contract graph AND
    /// slashing `slash_bps` of the negligent keeper's stake (50% to rescuer + 50% auto-refills policy budget!).
    pub fn bond_sla_keeper(
        env: Env,
        keeper: Address,
        policy_id: u64,
        stake_stroops: i128,
        sla_grace_ledgers: u32,
        slash_bps: u32,
    ) -> Result<SlaContract, VigilError> {
        keeper.require_auth();
        Self::extend_self_ttl(&env);

        let policy = Self::load_policy(&env, policy_id)?;
        if policy.paused {
            return Err(VigilError::PolicyPaused);
        }
        if stake_stroops <= 0 || sla_grace_ledgers == 0 || slash_bps < 500 || slash_bps > 10_000 {
            return Err(VigilError::InvalidSlaConfig);
        }
        for i in 0..policy.targets.len() {
            if keeper == policy.targets.get(i).unwrap() {
                return Err(VigilError::KeeperCannotBeTarget);
            }
        }
        let key = DataKey::Sla(policy_id);
        if let Some(existing) = env.storage().persistent().get::<_, SlaContract>(&key) {
            if existing.active {
                return Err(VigilError::SlaAlreadyActive);
            }
        }

        token::Client::new(&env, &policy.token).transfer(
            &keeper,
            &env.current_contract_address(),
            &stake_stroops,
        );
        let accounted = Self::get_total_accounted(&env, &policy.token);
        let next_acc = accounted
            .checked_add(stake_stroops)
            .ok_or(VigilError::Overflow)?;
        env.storage()
            .instance()
            .set(&DataKey::TotalAccounted(policy.token.clone()), &next_acc);

        let sla = SlaContract {
            policy_id,
            keeper,
            token: policy.token,
            stake_stroops,
            sla_grace_ledgers,
            slash_bps,
            active: true,
            slashes_suffered: 0,
        };
        env.storage().persistent().set(&key, &sla);
        env.storage()
            .persistent()
            .extend_ttl(&key, POLICY_TTL_THRESHOLD, POLICY_TTL_EXTEND_TO);
        Ok(sla)
    }

    /// Unbond SLA stake cleanly ONLY when policy is NOT overdue (prevents negligent keeper from fleeing before slash!).
    pub fn unbond_sla_keeper(
        env: Env,
        keeper: Address,
        policy_id: u64,
    ) -> Result<i128, VigilError> {
        keeper.require_auth();
        Self::extend_self_ttl(&env);

        let policy = Self::load_policy(&env, policy_id)?;
        let key = DataKey::Sla(policy_id);
        let mut sla: SlaContract = env
            .storage()
            .persistent()
            .get(&key)
            .ok_or(VigilError::SlaNotFound)?;
        if !sla.active || sla.keeper != keeper {
            return Err(VigilError::NotSlaKeeper);
        }
        if env.ledger().sequence() >= policy.next_eligible_ledger && !policy.paused {
            return Err(VigilError::CannotUnbondWhileOverdue);
        }

        let refund = sla.stake_stroops;
        sla.stake_stroops = 0;
        sla.active = false;
        env.storage().persistent().set(&key, &sla);

        let accounted = Self::get_total_accounted(&env, &sla.token);
        let next_acc = accounted
            .checked_sub(refund)
            .ok_or(VigilError::SolvencyViolation)?;
        env.storage()
            .instance()
            .set(&DataKey::TotalAccounted(sla.token.clone()), &next_acc);

        if refund > 0 {
            token::Client::new(&env, &sla.token).transfer(
                &env.current_contract_address(),
                &keeper,
                &refund,
            );
        }
        Ok(refund)
    }

    /// Permissionless SLA Breach Rescue & Slashing:
    /// When a bonded SLA keeper sleeps past `next_eligible_ledger + sla_grace_ledgers`, ANY rival
    /// watchtower executes this atomically:
    /// 1. Extends Protocol 30 TTL across the ENTIRE dependency graph (saving the protocol!).
    /// 2. Slashes `slash_bps` of the negligent keeper's bonded stake.
    /// 3. Pays `50%` of slashed stake + normal Reverse-Dutch-Auction bounty to the rescuer!
    /// 4. Auto-refills `50%` of slashed stake straight into `policy.budget` (extending protocol immortality!).
    pub fn execute_bump_and_slash_sla(
        env: Env,
        policy_id: u64,
        rescuer: Address,
    ) -> Result<SlaSlashReceipt, VigilError> {
        rescuer.require_auth();
        let key = DataKey::Sla(policy_id);
        let mut sla: SlaContract = env
            .storage()
            .persistent()
            .get(&key)
            .ok_or(VigilError::SlaNotFound)?;
        if !sla.active || sla.stake_stroops <= 0 {
            return Err(VigilError::SlaNotFound);
        }
        if rescuer == sla.keeper {
            return Err(VigilError::RescuerCannotBeNegligentKeeper);
        }

        let policy_before = Self::load_policy(&env, policy_id)?;
        let breach_ledger = policy_before
            .next_eligible_ledger
            .checked_add(sla.sla_grace_ledgers)
            .ok_or(VigilError::Overflow)?;
        if env.ledger().sequence() < breach_ledger {
            return Err(VigilError::SlaNotBreachedYet);
        }

        // 1. Execute the real Protocol 30 DAG TTL bump & normal bounty first!
        let bump = Self::execute_bump_internal(&env, policy_id, &rescuer)?;

        // 2. Slash negligent SLA keeper's stake: 50% rescue bonus -> rescuer, 50% -> policy.budget refill!
        let total_slashed = sla
            .stake_stroops
            .checked_mul(sla.slash_bps as i128)
            .ok_or(VigilError::Overflow)?
            / 10_000;
        let rescuer_bonus = total_slashed / 2;
        let protocol_refill = total_slashed
            .checked_sub(rescuer_bonus)
            .ok_or(VigilError::Overflow)?;

        let negligent_keeper = sla.keeper.clone();
        sla.stake_stroops = sla
            .stake_stroops
            .checked_sub(total_slashed)
            .ok_or(VigilError::Overflow)?;
        sla.slashes_suffered = sla
            .slashes_suffered
            .checked_add(1)
            .ok_or(VigilError::Overflow)?;
        if sla.stake_stroops == 0 {
            sla.active = false;
        }
        env.storage().persistent().set(&key, &sla);
        env.storage()
            .persistent()
            .extend_ttl(&key, POLICY_TTL_THRESHOLD, POLICY_TTL_EXTEND_TO);

        // Credit protocol_refill straight into policy.budget (remains accounted inside TotalAccounted!)
        if protocol_refill > 0 {
            let mut p = Self::load_policy(&env, policy_id)?;
            p.budget = p
                .budget
                .checked_add(protocol_refill)
                .ok_or(VigilError::Overflow)?;
            Self::save_policy(&env, &p);
        }

        // Subtract ONLY rescuer_bonus from TotalAccounted before transferring out to rescuer
        if rescuer_bonus > 0 {
            let accounted = Self::get_total_accounted(&env, &sla.token);
            let next_acc = accounted
                .checked_sub(rescuer_bonus)
                .ok_or(VigilError::SolvencyViolation)?;
            env.storage()
                .instance()
                .set(&DataKey::TotalAccounted(sla.token.clone()), &next_acc);
        }

        let slashes_n: u64 = env
            .storage()
            .instance()
            .get(&DataKey::TotalSlaSlashes)
            .unwrap_or(0u64)
            .checked_add(1)
            .ok_or(VigilError::Overflow)?;
        let slashed_sum: i128 = env
            .storage()
            .instance()
            .get(&DataKey::TotalSlaSlashedStroops)
            .unwrap_or(0i128)
            .checked_add(total_slashed)
            .ok_or(VigilError::Overflow)?;
        env.storage()
            .instance()
            .set(&DataKey::TotalSlaSlashes, &slashes_n);
        env.storage()
            .instance()
            .set(&DataKey::TotalSlaSlashedStroops, &slashed_sum);

        if rescuer_bonus > 0 {
            token::Client::new(&env, &sla.token).transfer(
                &env.current_contract_address(),
                &rescuer,
                &rescuer_bonus,
            );
        }

        Ok(SlaSlashReceipt {
            policy_id,
            negligent_keeper,
            rescuer,
            total_slashed,
            rescuer_bonus,
            protocol_refill,
            normal_bounty: bump.bounty_paid,
            targets_extended: bump.targets_extended,
        })
    }

    pub fn get_sla_contract(env: Env, policy_id: u64) -> Result<SlaContract, VigilError> {
        let key = DataKey::Sla(policy_id);
        env.storage()
            .persistent()
            .get(&key)
            .ok_or(VigilError::SlaNotFound)
    }

    /// Computes exact cryptographic worst-case survival runway (`budget / max_bounty * interval_ledgers`)
    /// at ~17,280 Stellar ledgers/day so protocols know their exact guaranteed immortality horizon!
    pub fn compute_endowment_runway(env: Env, policy_id: u64) -> Result<EndowmentRunway, VigilError> {
        let p = Self::load_policy(&env, policy_id)?;
        let bumps_min: u64 = if p.max_bounty > 0 && p.budget > 0 {
            (p.budget / p.max_bounty) as u64
        } else {
            0
        };
        let ledgers_min = bumps_min.saturating_mul(p.interval_ledgers as u64);
        let days_min = ledgers_min / 17_280;
        let is_healthy = Self::policy_health_check(&env, &p);
        Ok(EndowmentRunway {
            policy_id,
            budget_stroops: p.budget,
            guaranteed_bumps_min: bumps_min,
            guaranteed_ledgers_min: ledgers_min,
            estimated_days_min: days_min,
            is_healthy,
        })
    }

    /// Read-only Heartbeat Health Oracle queried by `VigilGuardAccount::__check_auth`!
    /// Returns `true` iff policy exists, is not paused, has budget >= max_bounty, and is not critically overdue.
    pub fn is_policy_healthy(env: Env, policy_id: u64) -> bool {
        match Self::load_policy(&env, policy_id) {
            Ok(p) => Self::policy_health_check(&env, &p),
            Err(_) => false,
        }
    }

    fn policy_health_check(env: &Env, p: &Policy) -> bool {
        if p.paused || p.budget < p.max_bounty {
            return false;
        }
        let now = env.ledger().sequence();
        // Critical threshold: overdue by more than ramp_ledgers + interval_ledgers (or SLA grace if bonded)
        let critical_offset = if let Some(sla) = env
            .storage()
            .persistent()
            .get::<_, SlaContract>(&DataKey::Sla(p.id))
        {
            if sla.active {
                sla.sla_grace_ledgers
            } else {
                p.ramp_ledgers.saturating_add(p.interval_ledgers)
            }
        } else {
            p.ramp_ledgers.saturating_add(p.interval_ledgers)
        };
        now < p.next_eligible_ledger.saturating_add(critical_offset)
    }

    /// Exact on-chain solvency invariant check: live SAC balance >= sum of all active policy budgets.
    pub fn audit_solvency(env: Env, token: Address) -> SolvencyAudit {
        let token_client = token::Client::new(&env, &token);
        let live_balance = token_client.balance(&env.current_contract_address());
        let total_accounted = Self::get_total_accounted(&env, &token);
        let is_solvent = live_balance >= total_accounted;
        let unattributed_surplus = if is_solvent {
            live_balance - total_accounted
        } else {
            0
        };
        SolvencyAudit {
            token,
            live_balance,
            total_accounted,
            unattributed_surplus,
            is_solvent,
            ledger_sequence: env.ledger().sequence(),
        }
    }

    fn execute_bump_internal(
        env: &Env,
        policy_id: u64,
        keeper: &Address,
    ) -> Result<BumpReceipt, VigilError> {
        let mut policy = Self::load_policy(env, policy_id)?;
        if policy.paused {
            return Err(VigilError::PolicyPaused);
        }

        let target_count = policy.targets.len();
        for i in 0..target_count {
            let t = policy.targets.get(i).ok_or(VigilError::EmptyTargets)?;
            if *keeper == t {
                return Err(VigilError::KeeperCannotBeTarget);
            }
        }

        if policy.max_bumps > 0 && policy.bump_count >= policy.max_bumps {
            return Err(VigilError::BumpLimitReached);
        }

        let current_ledger = env.ledger().sequence();
        if current_ledger < policy.next_eligible_ledger {
            return Err(VigilError::TooEarlyToBump);
        }

        let overdue_ledgers = current_ledger - policy.next_eligible_ledger;
        let bounty = Self::compute_auction_bounty(
            policy.min_bounty,
            policy.max_bounty,
            overdue_ledgers,
            policy.ramp_ledgers,
        )?;

        if policy.budget < bounty {
            return Err(VigilError::InsufficientBudget);
        }

        // Strict Checks-Effects-Interactions: commit state updates BEFORE external calls
        let next_eligible = current_ledger
            .checked_add(policy.interval_ledgers)
            .ok_or(VigilError::Overflow)?;

        policy.budget = policy
            .budget
            .checked_sub(bounty)
            .ok_or(VigilError::InsufficientBudget)?;
        policy.total_paid = policy
            .total_paid
            .checked_add(bounty)
            .ok_or(VigilError::Overflow)?;
        policy.bump_count = policy
            .bump_count
            .checked_add(1)
            .ok_or(VigilError::Overflow)?;
        policy.last_bumped_ledger = current_ledger;
        policy.next_eligible_ledger = next_eligible;

        let accounted = Self::get_total_accounted(env, &policy.token);
        let new_accounted = accounted
            .checked_sub(bounty)
            .ok_or(VigilError::SolvencyViolation)?;
        env.storage()
            .instance()
            .set(&DataKey::TotalAccounted(policy.token.clone()), &new_accounted);

        let total_bumps: u64 = env
            .storage()
            .instance()
            .get(&DataKey::TotalBumps)
            .unwrap_or(0u64)
            .checked_add(1)
            .ok_or(VigilError::Overflow)?;
        let total_targets_ext: u64 = env
            .storage()
            .instance()
            .get(&DataKey::TotalTargetsExtended)
            .unwrap_or(0u64)
            .checked_add(target_count as u64)
            .ok_or(VigilError::Overflow)?;
        let total_paid_global: i128 = env
            .storage()
            .instance()
            .get(&DataKey::TotalPaidGlobal)
            .unwrap_or(0i128)
            .checked_add(bounty)
            .ok_or(VigilError::Overflow)?;
        env.storage()
            .instance()
            .set(&DataKey::TotalBumps, &total_bumps);
        env.storage()
            .instance()
            .set(&DataKey::TotalTargetsExtended, &total_targets_ext);
        env.storage()
            .instance()
            .set(&DataKey::TotalPaidGlobal, &total_paid_global);

        Self::save_policy(env, &policy);

        // Execute real Stellar Protocol 30 V2 cross-contract TTL extension across the ENTIRE DAG
        let deployer = env.deployer();
        for i in 0..target_count {
            let t = policy.targets.get(i).ok_or(VigilError::EmptyTargets)?;
            match policy.scope {
                TtlScope::InstanceAndCode => {
                    deployer.extend_ttl_with_limits(
                        t,
                        policy.extend_to,
                        policy.min_extension,
                        policy.max_extension,
                    );
                }
                TtlScope::InstanceOnly => {
                    deployer.extend_ttl_for_contract_instance_with_limits(
                        t,
                        policy.extend_to,
                        policy.min_extension,
                        policy.max_extension,
                    );
                }
                TtlScope::CodeOnly => {
                    deployer.extend_ttl_for_code_with_limits(
                        t,
                        policy.extend_to,
                        policy.min_extension,
                        policy.max_extension,
                    );
                }
            }
        }

        // Self-preservation: keep VigilVault itself alive every time a keeper executes
        Self::extend_self_ttl(env);

        // Pay keeper bounty
        let token_client = token::Client::new(env, &policy.token);
        token_client.transfer(&env.current_contract_address(), keeper, &bounty);

        TtlBumpedEvent {
            policy_id,
            target: policy.target.clone(),
            targets_extended: target_count,
            keeper: keeper.clone(),
            executed_ledger: current_ledger,
            overdue_ledgers,
            bounty_paid: bounty,
            next_eligible_ledger: next_eligible,
        }
        .publish(env);

        Ok(BumpReceipt {
            policy_id,
            target: policy.target,
            targets_extended: target_count,
            keeper: keeper.clone(),
            executed_ledger: current_ledger,
            overdue_ledgers,
            bounty_paid: bounty,
            budget_remaining: policy.budget,
            next_eligible_ledger: next_eligible,
            bump_count: policy.bump_count,
        })
    }

    fn validate_targets(env: &Env, targets: &Vec<Address>) -> Result<(), VigilError> {
        let self_addr = env.current_contract_address();
        let len = targets.len();
        for i in 0..len {
            let a = targets.get(i).ok_or(VigilError::EmptyTargets)?;
            if a == self_addr {
                return Err(VigilError::InvalidTarget);
            }
            for j in (i + 1)..len {
                let b = targets.get(j).ok_or(VigilError::EmptyTargets)?;
                if a == b {
                    return Err(VigilError::DuplicateTarget);
                }
            }
        }
        Ok(())
    }

    fn compute_redeemable(shares: i128, total_shares: i128, budget: i128) -> Result<i128, VigilError> {
        if shares <= 0 || total_shares <= 0 || budget <= 0 {
            return Ok(0);
        }
        let num = shares.checked_mul(budget).ok_or(VigilError::Overflow)?;
        Ok(num / total_shares)
    }

    fn compute_auction_bounty(
        min_bounty: i128,
        max_bounty: i128,
        overdue_ledgers: u32,
        ramp_ledgers: u32,
    ) -> Result<i128, VigilError> {
        if ramp_ledgers == 0 || overdue_ledgers >= ramp_ledgers {
            return Ok(max_bounty);
        }
        let spread = max_bounty
            .checked_sub(min_bounty)
            .ok_or(VigilError::InvalidBountyRange)?;
        let num = spread
            .checked_mul(overdue_ledgers as i128)
            .ok_or(VigilError::Overflow)?;
        let delta = num / (ramp_ledgers as i128);
        min_bounty.checked_add(delta).ok_or(VigilError::Overflow)
    }

    fn load_policy(env: &Env, policy_id: u64) -> Result<Policy, VigilError> {
        let key = DataKey::Policy(policy_id);
        let policy: Policy = env
            .storage()
            .persistent()
            .get(&key)
            .ok_or(VigilError::PolicyNotFound)?;
        env.storage()
            .persistent()
            .extend_ttl(&key, POLICY_TTL_THRESHOLD, POLICY_TTL_EXTEND_TO);
        Ok(policy)
    }

    fn save_policy(env: &Env, policy: &Policy) {
        let key = DataKey::Policy(policy.id);
        env.storage().persistent().set(&key, policy);
        env.storage()
            .persistent()
            .extend_ttl(&key, POLICY_TTL_THRESHOLD, POLICY_TTL_EXTEND_TO);
    }

    fn load_sponsor_shares(env: &Env, policy_id: u64, sponsor: &Address) -> i128 {
        let key = DataKey::SponsorShares(policy_id, sponsor.clone());
        if let Some(s) = env.storage().persistent().get::<_, i128>(&key) {
            env.storage()
                .persistent()
                .extend_ttl(&key, POLICY_TTL_THRESHOLD, POLICY_TTL_EXTEND_TO);
            s
        } else {
            0
        }
    }

    fn save_sponsor_shares(env: &Env, policy_id: u64, sponsor: &Address, shares: i128) {
        let key = DataKey::SponsorShares(policy_id, sponsor.clone());
        env.storage().persistent().set(&key, &shares);
        env.storage()
            .persistent()
            .extend_ttl(&key, POLICY_TTL_THRESHOLD, POLICY_TTL_EXTEND_TO);
    }

    fn get_total_accounted(env: &Env, token: &Address) -> i128 {
        env.storage()
            .instance()
            .get(&DataKey::TotalAccounted(token.clone()))
            .unwrap_or(0i128)
    }

    fn extend_self_ttl(env: &Env) {
        env.storage()
            .instance()
            .extend_ttl(INSTANCE_TTL_THRESHOLD, INSTANCE_TTL_EXTEND_TO);
    }
}
