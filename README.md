# Vigil v2.0 — Contracts Expire. Their Dependencies Die First.

[![Aquarius Router DAG Contagion](https://stellar-vigil.vercel.app/api/badge/CBQDHNBFBZYE4MKPWBSJOPIYLW4SFSXAXUTSXJN76GNKYVYPCKWC6QUK?network=mainnet&graph=1)](https://stellar-vigil.vercel.app)
[![Blend Fixed Pool DAG Contagion](https://stellar-vigil.vercel.app/api/badge/CAJJZSGMMM3PD7N33TAPHGBUGTB43OC73HVIK2L2G6BNGGGYOSSYBXBD?network=mainnet&graph=1)](https://stellar-vigil.vercel.app)
[![Reflector FX Oracle DAG TTL](https://stellar-vigil.vercel.app/api/badge/CBKGPWGKSKZF52CFHMTRR23TBWTPMRDIYZ4O2P5VS65BMHYH4DXMCJZC?network=mainnet&graph=1)](https://stellar-vigil.vercel.app)
[![VigilVault v2.0 Testnet TTL](https://stellar-vigil.vercel.app/api/badge/CDNOFNPAYKTA4FLKH6TEH3LRK4IZNIUTUYQWEF42ATIFQOFXKOXYLFTX?network=testnet)](https://stellar-vigil.vercel.app)

![Vigil Keynote Poster](docs/vigil-poster.jpg)

**The Stellar State Archival Immune System: Live Mainnet Depth-2 XDR Dependency-Graph Contagion Scanner · SEP-41 Per-User Persistent Position TTL Scanner · Atomic 16-Contract DAG Keep-Alive & Multi-Protocol Batch Sweep (`VigilVault v2.0`) · Permissionless ERC-4626 Public-Good Rent Escrow · 1-Click Whole-DAG `RestoreFootprint` XDR Builder.**

Built natively on **Stellar Protocol 30 ("Bell")** (`soroban-sdk 30.0.0`, `stellar-cli 30.1.0`, `@stellar/stellar-sdk 17.5.0`).

- **Live Web App (Mainnet DAG Contagion + Wallet Position Scanner + Testnet 3-DAG Keeper & 8/8 Attack Lab — 0 Wallet Required):** https://stellar-vigil.vercel.app
- **Demo Video (1080p Live Walkthrough):** https://youtu.be/Uf30Dq5uq00
- **DoraHacks BUIDL (`#56239`):** https://dorahacks.io/build/56239
- **Source Code (MIT · `30/30` Rust tests):** https://github.com/PhucPM89/stellar-vigil
- **`VigilVault v2.0` Testnet Contract (`28,421 B` WASM · 18 exported fns):** [`CDNOFNPAYKTA4FLKH6TEH3LRK4IZNIUTUYQWEF42ATIFQOFXKOXYLFTX`](https://stellar.expert/explorer/testnet/contract/CDNOFNPAYKTA4FLKH6TEH3LRK4IZNIUTUYQWEF42ATIFQOFXKOXYLFTX)
- **Live 1-TX Atomic 3-Contract DeFi DAG Bump (`+229,050` ledgers across Router + Factory + Oracle in 1 TX!):** [`9e40677f...1270`](https://stellar.expert/explorer/testnet/tx/9e40677f199ca946c3b31c936283cf9d9ed184bc229b96f76b2651d1d8751270)
- **Live ERC-4626 Public-Good Community Co-Sponsorship (`+10 XLM`):** [`67f7afe7...0ff8`](https://stellar.expert/explorer/testnet/tx/67f7afe7cfb1e28b236ec50e21d3af86ff5ac8501c0d67b0ce448316e69e0ff8) · **20% Pro-Rata Share Redemption (`0` stroops drift):** [`208cbd19...7eb9`](https://stellar.expert/explorer/testnet/tx/208cbd193b3b4ca16146b49fa8235e77d8b809a68af7d8fac8c9fbfcd9427eb9)
- **Live 1-TX Multi-Protocol Atomic Batch Sweep (`execute_sweep_batch([2, 3])`):** [`ab24f21b...d11c`](https://stellar.expert/explorer/testnet/tx/ab24f21b66adbc38908c9c1339b047734c4cec5d4420ba0765d6fc4b2ea7d11c)
- **Verified Native L1 `Operation.extendFootprintTtl` (`450,000` ledgers):** [`1ca0f4dd...2a70`](https://stellar.expert/explorer/testnet/tx/1ca0f4dd11041cd26083aca318cb48efbab3a27ca7c58731bb742b648d822a70)

---

## Real Live Mainnet Discovery (Why Vigil v2.0 Exists)

Every Soroban tool checks only a contract's **own** TTL. By recursively parsing raw on-chain `ContractInstance` XDR storage across Stellar Public Mainnet today, **Vigil v2.0 uncovered hidden archival contagion inside Stellar's largest flagship DeFi protocols**:

| Live Mainnet Protocol | Self Contract TTL | Hidden Weakest-Link Dependency (Live XDR) | True Graph Survival TTL |
|---|---|---|---|
| **Aquarius Router** (`CBQDHN...6QUK`) | `169.0 days` (looks safe) | `SwapRouter` (`CBYVP7...UBQK`) — **Instance + WASM `0.0d`** | **`0.0 days` (DEAD DEPENDENCY)** |
| **Blend Fixed Pool** (`CAJJZS...BXBD`) | `31.8 days` (looks safe) | `Backstop → PoolFact` (`CDSYOA...4QSU`) `0.0d` + `BLNDTkn` `6.2d` | **`0.0 days` (DEAD) / `6.2d` Token** |
| **Reflector FX Oracle** (`CBKGPW...CJZC`) | `56.4 days` (looks safe) | `retention` (`CBLLEW...CIZA`) — **`6.6 days` (8.5× shorter)** | **`6.6 days` (CRITICAL BOTTLENECK)** |
| **Blend Backstop Vault** (`CAQQR5...3IM7`) | `31.1 days` instance | Personal `Persistent` `Balance(BLND)` (`3.03M BLND`) | **`22.4 days` (Independent Position Clock)** |

---

## 4 Protocol-Level Innovations in Vigil v2.0

1. **Recursive Depth-2 On-Chain XDR Dependency-Graph Contagion Scanner (`/api/xray/dag` + `?graph=1` SVG Badges):** Automatically extracts every embedded Router, Factory, Oracle, Backstop, and Token `C...` address from raw `ContractInstance` XDR, inspects every node + shared WASM hash live, computes `True Graph Survival TTL`, and generates a **1-Click Whole-DAG `RestoreFootprint` / `ExtendFootprintTtl` XDR**.
2. **SEP-41 Per-User `Persistent` Position TTL Scanner (`/api/xray/wallet`):** Inspects any Stellar Mainnet `G...` wallet or `C...` vault's individual `StorageType::Persistent` `Balance(address)` entries (which expire independently of the token contract!) and builds a **1-click batched `ExtendFootprintTtl` XDR**.
3. **Atomic 16-Contract DAG Keep-Alive & Multi-Protocol Batch Sweep (`VigilVault v2.0`):** `register_graph_policy` + `execute_bump` atomically extend up to 16 contracts in ONE Protocol 30 V2 `extend_ttl_with_limits` TX (proven live: `+229,050` ledgers across Router, Factory, and Oracle in 1 TX!), while `execute_sweep_batch` lets permissionless keepers sweep up to 16 overdue policies across different protocols in 1 TX.
4. **ERC-4626 Public-Good Co-Sponsorship Pool (`sponsor_policy` + `withdraw_sponsor`):** Any user, LP, or DAO can co-fund keep-alive rent for public infrastructure with exact scaled-share accounting (`0` stroops solvency drift, floor-rounded redemptions, and `CannotDrainCommunityFunds` mathematically preventing policy owners from ever raiding community sponsors' XLM!).

---

## Independent Zero-Key Verification (30 Seconds)

```bash
git clone https://github.com/PhucPM89/stellar-vigil.git
cd stellar-vigil

# 1. Run all 30 Rust unit & adversarial security tests (0 warnings)
cargo test

# 2. Independent live Protocol 30 Testnet + Mainnet audit (zero keys, 0 stroops drift)
cd scripts && npm install && node verify-vigil-live.mjs

# 3. Run the open-source permissionless Keeper Bot profitability scan (zero keys)
cd ../keeper && npm install && node vigil-keeper.mjs --once
```

---

## Honest Limits

- **Mainnet Read / Testnet Write:** Mainnet DAG Contagion Scanner, SEP-41 Personal Position Scanner, SVG Badges, and XDR Simulation query **Stellar Public Mainnet Protocol 30** live today (`https://mainnet.sorobanrpc.com`). `VigilVault v2.0` runs on **Stellar Protocol 30 Testnet** so judges can trigger live 3-contract DAG bumps and 8-vector Attack Lab calls with zero Mainnet XLM cost; the identical `28,421 B` WASM deploys unchanged to Mainnet.
- **Soroban Host Blindness on `extend_ttl_with_limits`:** Soroban's host function returns `()` and silently no-ops when a target is already past `extend_to`; `VigilVault v2.0` enforces strict per-policy `next_eligible_ledger` cooldowns, CEI solvency accounting, and ERC-4626 sponsor isolation to prevent empty-bump farming.


## v5.0 Zero-Oracle Post-Expiry Liveness-Probe Survival & Resurrection Oracle (`contracts/vigil_resurrection`)
- **Contract ID**: `CDCZ74X2WQ6CUL3NTNORKOTDJ5XQW6DP6HIUOKH7GLUZ2ACEFMXXG3OQ` (20,934 B optimized WASM)
- **Solves Soroban Persistent-Key Archival With Zero Oracles**: Locks a survival bounty for ANY immutable Soroban contract + `probe_fn` until `unlock_ledger = L_expire + 1`. Calling `env.invoke_contract` past `unlock_ledger` physically traps (`ArchivedEntry`) unless a keeper genuinely paid `ExtendFootprintTtl`/`RestoreFootprint` for both the contract and its persistent keys. Anti-MEV Commit-Claim prevents front-running.
- **Live Zero-Oracle Survival Proof**: TX `b85d40f9677606be90ca4cc47a357e1375abcfc479595d7bf736d53079d33006` (Ledger `#6436585`, `0.0028 XLM` fee, paid 3.00 XLM bounty, 0 drift).
- **Totals**: 31/31 Rust tests PASS | 12/12 Live Attack Lab PASS | 6 Live Contracts | 0 stroops drift.
