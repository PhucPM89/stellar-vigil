#![no_std]

use soroban_sdk::{
    auth::{Context, CustomAccountInterface},
    contract, contractclient, contracterror, contractimpl, contracttype,
    crypto::Hash,
    Address, Bytes, BytesN, Env, Symbol, Vec,
};

#[allow(dead_code)]
#[contractclient(name = "VigilHealthClient")]
pub trait VigilHealthOracle {
    fn is_policy_healthy(env: Env, policy_id: u64) -> bool;
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum GuardError {
    NotInitialized = 1,
    DependencyArchivalRisk = 2,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct GuardState {
    pub owner_ed25519_pk: BytesN<32>,
    pub vigil_vault: Address,
    pub policy_id: u64,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    State,
}

#[contract]
pub struct VigilGuardAccount;

#[contractimpl]
impl VigilGuardAccount {
    pub fn __constructor(
        env: Env,
        owner_ed25519_pk: BytesN<32>,
        vigil_vault: Address,
        policy_id: u64,
    ) {
        let st = GuardState {
            owner_ed25519_pk,
            vigil_vault,
            policy_id,
        };
        env.storage().instance().set(&DataKey::State, &st);
        env.storage().instance().extend_ttl(50_000, 500_000);
    }

    pub fn get_state(env: Env) -> Result<GuardState, GuardError> {
        env.storage()
            .instance()
            .get(&DataKey::State)
            .ok_or(GuardError::NotInitialized)
    }

    pub fn check_live_health(env: Env) -> Result<bool, GuardError> {
        let st = Self::get_state(env.clone())?;
        Ok(VigilHealthClient::new(&env, &st.vigil_vault).is_policy_healthy(&st.policy_id))
    }
}

#[contractimpl]
impl CustomAccountInterface for VigilGuardAccount {
    type Signature = BytesN<64>;
    type Error = GuardError;

    /// Strictly read-only Heartbeat `__check_auth`:
    /// 1. Verifies Ed25519 signature over `signature_payload`.
    /// 2. Queries `VigilVault::is_policy_healthy(policy_id)` live!
    /// 3. If the protocol's critical dependency graph is under archival risk (`!healthy`),
    ///    atomically blocks all outgoing spends EXCEPT rescue calls (`top_up_policy` / `execute_bump`)
    ///    to `vigil_vault` so the treasury can always fund its own immortality!
    fn __check_auth(
        env: Env,
        signature_payload: Hash<32>,
        signature: BytesN<64>,
        auth_contexts: Vec<Context>,
    ) -> Result<(), GuardError> {
        let st: GuardState = env
            .storage()
            .instance()
            .get(&DataKey::State)
            .ok_or(GuardError::NotInitialized)?;

        let payload_bytes = Bytes::from_slice(&env, &signature_payload.to_array());
        env.crypto()
            .ed25519_verify(&st.owner_ed25519_pk, &payload_bytes, &signature);

        let healthy = VigilHealthClient::new(&env, &st.vigil_vault).is_policy_healthy(&st.policy_id);
        if !healthy {
            let top_up_sym = Symbol::new(&env, "top_up_policy");
            let bump_sym = Symbol::new(&env, "execute_bump");
            let slash_sym = Symbol::new(&env, "execute_bump_and_slash_sla");
            for ctx in auth_contexts.iter() {
                match ctx {
                    Context::Contract(cc) => {
                        let is_rescue = cc.contract == st.vigil_vault
                            && (cc.fn_name == top_up_sym
                                || cc.fn_name == bump_sym
                                || cc.fn_name == slash_sym);
                        if !is_rescue {
                            return Err(GuardError::DependencyArchivalRisk);
                        }
                    }
                    _ => return Err(GuardError::DependencyArchivalRisk),
                }
            }
        }
        Ok(())
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use ed25519_dalek::{Signer, SigningKey};
    use soroban_sdk::{
        auth::ContractContext,
        contract, contractimpl,
        testutils::Address as _,
        vec, Address, BytesN, Env, IntoVal, Symbol,
    };

    #[contract]
    struct MockVigilOracle;

    #[contractimpl]
    impl MockVigilOracle {
        pub fn set_healthy(env: Env, ok: bool) {
            env.storage().instance().set(&Symbol::new(&env, "ok"), &ok);
        }
        pub fn is_policy_healthy(env: Env, _policy_id: u64) -> bool {
            env.storage().instance().get(&Symbol::new(&env, "ok")).unwrap_or(true)
        }
    }

    #[test]
    fn test_vigil_guard_account_blocks_spends_under_archival_risk_and_allows_rescue() {
        let env = Env::default();
        let sk = SigningKey::from_bytes(&[7u8; 32]);
        let pk = BytesN::from_array(&env, &sk.verifying_key().to_bytes());
        let vault_id = env.register(MockVigilOracle, ());
        let oracle = MockVigilOracleClient::new(&env, &vault_id);

        let acct = env.register(VigilGuardAccount, (pk, vault_id.clone(), 1u64));
        let client = VigilGuardAccountClient::new(&env, &acct);

        let payload = BytesN::from_array(&env, &[0x42u8; 32]);
        let sig = BytesN::from_array(&env, &sk.sign(&payload.to_array()).to_bytes());

        let outbound_spend = vec![
            &env,
            Context::Contract(ContractContext {
                contract: Address::generate(&env),
                fn_name: Symbol::new(&env, "transfer"),
                args: vec![&env],
            }),
        ];
        let rescue_topup = vec![
            &env,
            Context::Contract(ContractContext {
                contract: vault_id.clone(),
                fn_name: Symbol::new(&env, "top_up_policy"),
                args: vec![&env],
            }),
        ];

        // Healthy -> normal DeFi spend passes!
        assert!(client.check_live_health());
        assert_eq!(
            env.try_invoke_contract_check_auth::<GuardError>(&acct, &payload, sig.clone().into_val(&env), &outbound_spend),
            Ok(())
        );

        // Archival risk triggered -> outbound spend BLOCKED, rescue top_up_policy ALLOWED!
        oracle.set_healthy(&false);
        assert!(!client.check_live_health());
        assert_eq!(
            env.try_invoke_contract_check_auth::<GuardError>(&acct, &payload, sig.clone().into_val(&env), &outbound_spend),
            Err(Ok(GuardError::DependencyArchivalRisk))
        );
        assert_eq!(
            env.try_invoke_contract_check_auth::<GuardError>(&acct, &payload, sig.into_val(&env), &rescue_topup),
            Ok(())
        );
    }
}
