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
pub struct VaultStats {
    pub policy_count: u64,
    pub total_bumps_executed: u64,
    pub total_targets_extended: u64,
    pub total_bounties_paid_stroops: i128,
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
            ledger_sequence: env.ledger().sequence(),
        }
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
