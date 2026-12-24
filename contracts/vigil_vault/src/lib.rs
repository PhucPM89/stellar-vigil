#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, token, Address, Env, String,
};

#[cfg(test)]
mod test;

const INSTANCE_TTL_THRESHOLD: u32 = 50_000;
const INSTANCE_TTL_EXTEND_TO: u32 = 500_000;
const POLICY_TTL_THRESHOLD: u32 = 50_000;
const POLICY_TTL_EXTEND_TO: u32 = 500_000;
const MAX_LABEL_LEN: u32 = 64;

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
    pub target: Address,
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
    pub paused: bool,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct BumpReceipt {
    pub policy_id: u64,
    pub target: Address,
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
    pub total_bounties_paid_stroops: i128,
    pub ledger_sequence: u32,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    NextPolicyId,
    Policy(u64),
    TotalAccounted(Address),
    TotalBumps,
    TotalPaidGlobal,
}

#[contractevent(topics = ["vigil", "policy_created"])]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PolicyCreatedEvent {
    #[topic]
    pub policy_id: u64,
    pub owner: Address,
    pub target: Address,
    pub deposit: i128,
    pub next_eligible_ledger: u32,
}

#[contractevent(topics = ["vigil", "ttl_bumped"])]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct TtlBumpedEvent {
    #[topic]
    pub policy_id: u64,
    pub target: Address,
    pub keeper: Address,
    pub executed_ledger: u32,
    pub overdue_ledgers: u32,
    pub bounty_paid: i128,
    pub next_eligible_ledger: u32,
}

#[contractevent(topics = ["vigil", "budget_changed"])]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct BudgetChangedEvent {
    #[topic]
    pub policy_id: u64,
    pub actor: Address,
    pub delta: i128,
    pub new_budget: i128,
}

#[contract]
pub struct VigilVault;

#[contractimpl]
impl VigilVault {
    /// Register an autonomous State Archival Keep-Alive policy for any Soroban contract `target`.
    /// Uses Stellar Protocol 30 `extend_ttl_with_limits` V2 host primitives paired with a
    /// Reverse-Dutch-Auction keeper bounty so contracts stay alive at minimum market cost.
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
        owner.require_auth();

        if target == env.current_contract_address() {
            return Err(VigilError::InvalidTarget);
        }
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

        let policy = Policy {
            id: policy_id,
            owner: owner.clone(),
            target: target.clone(),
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
        Self::extend_self_ttl(&env);

        PolicyCreatedEvent {
            policy_id,
            owner,
            target,
            deposit: initial_deposit,
            next_eligible_ledger: next_eligible,
        }
        .publish(&env);

        Ok(policy_id)
    }

    /// Permissionless keeper entrypoint.
    /// Enforces hard ledger-schedule cooldown (eliminating no-op bump griefing), executes
    /// Protocol 30 `extend_ttl_with_limits` V2 on `policy.target`, and pays the exact
    /// Reverse-Dutch-Auction bounty to `keeper`.
    pub fn execute_bump(
        env: Env,
        policy_id: u64,
        keeper: Address,
    ) -> Result<BumpReceipt, VigilError> {
        keeper.require_auth();

        let mut policy = Self::load_policy(&env, policy_id)?;
        if policy.paused {
            return Err(VigilError::PolicyPaused);
        }
        if keeper == policy.target {
            return Err(VigilError::KeeperCannotBeTarget);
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

        let accounted = Self::get_total_accounted(&env, &policy.token);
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
            .set(&DataKey::TotalPaidGlobal, &total_paid_global);

        Self::save_policy(&env, &policy);

        // Execute real Stellar Protocol 30 V2 cross-contract TTL extension
        let deployer = env.deployer();
        match policy.scope {
            TtlScope::InstanceAndCode => {
                deployer.extend_ttl_with_limits(
                    policy.target.clone(),
                    policy.extend_to,
                    policy.min_extension,
                    policy.max_extension,
                );
            }
            TtlScope::InstanceOnly => {
                deployer.extend_ttl_for_contract_instance_with_limits(
                    policy.target.clone(),
                    policy.extend_to,
                    policy.min_extension,
                    policy.max_extension,
                );
            }
            TtlScope::CodeOnly => {
                deployer.extend_ttl_for_code_with_limits(
                    policy.target.clone(),
                    policy.extend_to,
                    policy.min_extension,
                    policy.max_extension,
                );
            }
        }

        // Self-preservation: keep VigilVault itself alive every time a keeper executes
        Self::extend_self_ttl(&env);

        // Pay keeper bounty
        let token_client = token::Client::new(&env, &policy.token);
        token_client.transfer(&env.current_contract_address(), &keeper, &bounty);

        TtlBumpedEvent {
            policy_id,
            target: policy.target.clone(),
            keeper: keeper.clone(),
            executed_ledger: current_ledger,
            overdue_ledgers,
            bounty_paid: bounty,
            next_eligible_ledger: next_eligible,
        }
        .publish(&env);

        Ok(BumpReceipt {
            policy_id,
            target: policy.target,
            keeper,
            executed_ledger: current_ledger,
            overdue_ledgers,
            bounty_paid: bounty,
            budget_remaining: policy.budget,
            next_eligible_ledger: next_eligible,
            bump_count: policy.bump_count,
        })
    }

    /// Permissionless top-up: anyone (DAO, user, community) can extend a contract's rent runway.
    pub fn top_up_policy(
        env: Env,
        policy_id: u64,
        funder: Address,
        amount: i128,
    ) -> Result<i128, VigilError> {
        funder.require_auth();
        if amount <= 0 {
            return Err(VigilError::InvalidDeposit);
        }

        let mut policy = Self::load_policy(&env, policy_id)?;
        let token_client = token::Client::new(&env, &policy.token);
        token_client.transfer(&funder, &env.current_contract_address(), &amount);

        policy.budget = policy
            .budget
            .checked_add(amount)
            .ok_or(VigilError::Overflow)?;
        let accounted = Self::get_total_accounted(&env, &policy.token);
        let new_accounted = accounted.checked_add(amount).ok_or(VigilError::Overflow)?;
        env.storage()
            .instance()
            .set(&DataKey::TotalAccounted(policy.token.clone()), &new_accounted);

        Self::save_policy(&env, &policy);
        Self::extend_self_ttl(&env);

        BudgetChangedEvent {
            policy_id,
            actor: funder,
            delta: amount,
            new_budget: policy.budget,
        }
        .publish(&env);

        Ok(policy.budget)
    }

    /// Owner withdraws unused rent reserve from a policy without violating global solvency.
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

        if policy.budget < amount {
            return Err(VigilError::InsufficientBudget);
        }

        policy.budget = policy
            .budget
            .checked_sub(amount)
            .ok_or(VigilError::InsufficientBudget)?;
        let accounted = Self::get_total_accounted(&env, &policy.token);
        let new_accounted = accounted
            .checked_sub(amount)
            .ok_or(VigilError::SolvencyViolation)?;
        env.storage()
            .instance()
            .set(&DataKey::TotalAccounted(policy.token.clone()), &new_accounted);

        Self::save_policy(&env, &policy);

        let token_client = token::Client::new(&env, &policy.token);
        token_client.transfer(&env.current_contract_address(), &policy.owner, &amount);

        BudgetChangedEvent {
            policy_id,
            actor: policy.owner,
            delta: -amount,
            new_budget: policy.budget,
        }
        .publish(&env);

        Ok(policy.budget)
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
            paused: policy.paused,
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
