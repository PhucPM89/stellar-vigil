# Vigil v3.0 — Perpetual Soroban Liveness Layer: Bonded SLA Keeper Slashing, Native Heartbeat Smart Account (__check_auth), 3-Contract DAG Keep-Alive & Mainnet State Archival X-Ray on Stellar Protocol 30

**Live Production App:** https://stellar-vigil.vercel.app  
**GitHub Repository:** https://github.com/PhucPM89/stellar-vigil  
**Live Protocol 30 Contracts:**
- `VigilVault v3.0` (`36,695 B` WASM · 24 fns): `CDNOFNPAYKTA4FLKH6TEH3LRK4IZNIUTUYQWEF42ATIFQOFXKOXYLFTX`
- `VigilGuardAccount v3.0` (`7,538 B` WASM · Read-Only `CustomAccountInterface::__check_auth` Heartbeat Guard): `CAU2ED4I6VLQXS2BQQSQMFZ6FWBFGZSATFKFGJ2VRZMN36KUEXIVUH63`
- **Atomic 3-Contract DeFi DAG Demo Targets:** Router `CA4WMOPA6HUHLA7OUUPAAGGWXJ5SNTFY52KNHHIUBHV4YXRNFBLXG7UQ` · Factory `CA5IBY6SAHWFRP43TYRDARM3UDI6NOSUYRVYXS756YCVTSMBF3FUNZWL` · Oracle `CDKXZX72PM7KICOTMMW42HJNHJQR47NKH2MRJW77STPVAOYEBAGECHDJ`

## Problem Statement
Soroban State Archival silently breaks DeFi protocols when any contract in a multi-contract dependency graph (Router, Factory, Oracle, Pool) expires. Simple permissionless cron keepers offer ZERO liveness SLA guarantee (bots can go offline during gas spikes with zero penalty) and protocol treasuries have no on-chain guard stopping unsafe execution against expiring dependencies.

## Architecture & First-Principles Breakthroughs (Vigil v3.0)
1. **Bonded SLA Watchtower Market with On-Chain Slashing & Auto-Refill (`bond_sla_keeper`, `execute_bump_and_slash_sla`, `unbond_sla_keeper`):** Keepers stake XLM collateral underwriting a protocol's liveness SLA (`sla_grace_ledgers`, `slash_bps`) and cannot flee while overdue (`CannotUnbondWhileOverdue`). If a bonded keeper sleeps past the SLA deadline, ANY rival watchtower atomically executes Protocol 30 `extend_ttl_with_limits` across the entire DAG, **slashes `slash_bps` of the negligent keeper's stake**, pays **50% rescue bonus + auction bounty** to the rescuer, and **auto-refills 50% straight into `policy.budget`** to extend the protocol's perpetual life!
2. **Native Soroban `VigilGuardAccount` (`CustomAccountInterface::__check_auth` Heartbeat Smart Account):** Queries `VigilVault::is_policy_healthy(policy_id)` read-only on every outgoing treasury TX — atomically blocking unsafe DeFi spends (`DependencyArchivalRisk`) if critical dependencies face archival, while ALWAYS allowing `top_up_policy` / `execute_bump` rescue calls!
3. **Perpetual Endowment Runway (`compute_endowment_runway`) + Atomic 3-Contract DAG Keep-Alive + ERC-4626 Community Co-Sponsorship + Live Mainnet Archival X-Ray:** Real-time Soroban Mainnet TTL scanner + RestoreFootprint XDR builder.

## Verified Live Protocol 30 Testnet Proofs
- **v3.0 LIVE SLA Breach Rescue & 40% Keeper Stake Slash (+2 XLM Rescuer + 2 XLM Auto-Refill, Ledger `#6433519`):** `https://stellar.expert/explorer/testnet/tx/da14ec9cabf941f1b3bbb73dc5867c7c93bc045d11fbb4528a8cb49a0b739a1b`
- **v3.0 SLA Keeper Collateral Bond (10 XLM, Ledger `#6433516`):** `https://stellar.expert/explorer/testnet/tx/9424b049a93d6723525c5b8893697ba8dd8f944850971cda3b1d1f32cdefc3cc`
- **Atomic 3-Contract DAG TTL Bump (+229,049 Ledgers × 3 in 1 TX, Ledger `#6433505`):** `https://stellar.expert/explorer/testnet/tx/86f561173cc7b5048aaa17dc9e2bad5898cee3bb06432fd683884ce3894a1ac3`
- **1-TX Atomic Multi-Protocol Batch Sweep (Ledger `#6433510`):** `https://stellar.expert/explorer/testnet/tx/4a481564b7157fc326179b8e4f4b0b15caf4550ffe2a24a077723d1a2877106e`
- **Native L1 `ExtendFootprintTtlOp` (450,000 Ledgers, Ledger `#6433514`):** `https://stellar.expert/explorer/testnet/tx/d8682091e8d1401756a933552a3820e69dbeaeba4acbb3d63c0c23914a697c4a`

## Verification Suite
- `cargo test --workspace` -> **30/30 PASS** across 3 crates (`29` `vigil_vault` + `1` `vigil_guard_account`, `0` warnings)
- `cd scripts && npm install && node verify-vigil-live.mjs` -> **100% PASS** (`60.7468572/60.7468572 XLM`, `0` stroops drift, `VigilGuardAccount` live health = `true`, Mainnet USDC SAC live TTL verified)


## v5.0 Zero-Oracle Post-Expiry Liveness-Probe Survival & Resurrection Oracle (`contracts/vigil_resurrection`)
- **Contract ID**: `CDCZ74X2WQ6CUL3NTNORKOTDJ5XQW6DP6HIUOKH7GLUZ2ACEFMXXG3OQ` (20,934 B optimized WASM)
- **Solves Soroban Persistent-Key Archival With Zero Oracles**: Locks a survival bounty for ANY immutable Soroban contract + `probe_fn` until `unlock_ledger = L_expire + 1`. Calling `env.invoke_contract` past `unlock_ledger` physically traps (`ArchivedEntry`) unless a keeper genuinely paid `ExtendFootprintTtl`/`RestoreFootprint` for both the contract and its persistent keys. Anti-MEV Commit-Claim prevents front-running.
- **Live Zero-Oracle Survival Proof**: TX `b85d40f9677606be90ca4cc47a357e1375abcfc479595d7bf736d53079d33006` (Ledger `#6436585`, `0.0028 XLM` fee, paid 3.00 XLM bounty, 0 drift).
- **Totals**: 31/31 Rust tests PASS | 12/12 Live Attack Lab PASS | 6 Live Contracts | 0 stroops drift.
