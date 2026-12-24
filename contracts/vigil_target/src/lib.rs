#![no_std]

use soroban_sdk::{contract, contractimpl, symbol_short, Env, Symbol};

const KEY_HEARTBEAT: Symbol = symbol_short!("BEAT");

/// Minimal third-party Soroban contract protected by VigilVault on Testnet.
/// Demonstrates real cross-contract Protocol 30 TTL extension & persistent entry survival.
#[contract]
pub struct VigilTargetDemo;

#[contractimpl]
impl VigilTargetDemo {
    pub fn ping(env: Env) -> u64 {
        let count: u64 = env.storage().persistent().get(&KEY_HEARTBEAT).unwrap_or(0) + 1;
        env.storage().persistent().set(&KEY_HEARTBEAT, &count);
        env.storage().instance().extend_ttl(100, 1000);
        count
    }

    pub fn heartbeat_count(env: Env) -> u64 {
        env.storage().persistent().get(&KEY_HEARTBEAT).unwrap_or(0)
    }
}
