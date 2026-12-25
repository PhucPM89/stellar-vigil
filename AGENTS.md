# AGENTS.md — Vigil Engineering & Verification Guide

This file documents exact build, test, and live verification commands for **Vigil** (Stellar Protocol 30 State Archival X-Ray, Autonomous Reverse-Dutch-Auction Keep-Alive Vault, and RestoreFootprint XDR Builder).

## Core Contract Invariants (`contracts/vigil_vault/src/lib.rs`)

1. **No-Op Farming Defense (Cooldown State Machine):**
   - Soroban Protocol 30's `env.deployer().extend_ttl_with_limits` is a silent no-op if a target contract's TTL already exceeds `extend_to`.
   - `execute_bump` MUST enforce `env.ledger().sequence() >= policy.next_eligible_ledger` (`VigilError::TooEarlyToBump = 10`) and advance `next_eligible_ledger = current_ledger + interval_ledgers` BEFORE external calls.
2. **Checks-Effects-Interactions & Exact Solvency:**
   - Every `register_policy`, `top_up_policy`, `execute_bump`, and `withdraw_budget` MUST maintain `token.balance(vault) >= total_accounted(token)`.
   - `audit_solvency(token)` verifies exact on-chain balance reconciliation.
3. **Reverse-Dutch-Auction Bounds:**
   - `min_bounty > 0` and `max_bounty >= min_bounty`.
   - Bounty ramps linearly from `min_bounty` to `max_bounty` across `ramp_ledgers` overdue ledgers and caps strictly at `max_bounty`.
4. **Anti-Loop Guards:**
   - `target != env.current_contract_address()` (`VigilError::InvalidTarget = 7`).
   - `keeper != policy.target` (`VigilError::KeeperCannotBeTarget = 12`).
5. **Protocol 30 Host Compatibility:**
   - `soroban-sdk = "30.0.0"` (`30.1.0` locked), target `wasm32v1-none`, uses V2 host primitives `extend_ttl_with_limits`, `extend_ttl_for_contract_instance_with_limits`, and `extend_ttl_for_code_with_limits`.

## How to Build, Test & Verify Locally

```bash
# 1. Run all 30 Rust unit & adversarial security tests (29 vigil_vault + 1 vigil_guard_account, 0 warnings)
cargo test --workspace

# 2. Build optimized Protocol 30 WASM binaries (stellar-cli 30.0.0+)
stellar contract build

# 3. Verify live Stellar Testnet + Mainnet state without private keys
cd scripts && npm install && node verify-vigil-live.mjs

# 4. Run the web application locally (http://localhost:3000)
cd web && npm install && npm run dev
```

## Environment Variables (Optional)

- `VIGIL_TESTNET_KEEPER_SECRET` (optional, Testnet only): Enables live broadcasting in `POST /api/vault/bump`. When unset, the endpoint safely simulates `execute_bump` live against Stellar Testnet RPC with zero keys required.
- Never commit `.secrets.local.json`, `.env`, or `.env.local`.

- v5.0 `VigilSurvivalOracle` (`contracts/vigil_resurrection`): `CDDRTJ2ZW23YHY3BIG6W5GVZSJMIPUVM3EZMWBZBEIP75BLYTWEA53E2` (Zero-Oracle Post-Expiry Liveness-Probe Claim TX `b85d40f9...`).
- **Verified v5.0 Totals**: 32/32 Rust tests PASS (`29` `vigil_vault` + `1` `vigil_guard_account` + `2` `vigil_resurrection`) | 12/12 Live Attack Lab PASS | 0 stroops solvency drift | Demo Video: https://youtu.be/C7mzrAtQR4M
