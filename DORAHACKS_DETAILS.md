# Vigil v2.0 — Contracts Expire. Their Dependencies Die First.

**The Stellar State Archival Immune System: Live Mainnet Depth-2 XDR Dependency-Graph Contagion Scanner · SEP-41 Per-User Persistent Position TTL Scanner · Atomic 16-Contract DAG Keep-Alive & Multi-Protocol Batch Sweep (`VigilVault v2.0`) · Permissionless ERC-4626 Public-Good Rent Escrow · 1-Click Whole-DAG `RestoreFootprint` XDR Builder.**

Built natively on **Stellar Protocol 30 ("Bell")** (`soroban-sdk 30.0.0`, `stellar-cli 30.1.0`, `@stellar/stellar-sdk 17.5.0`).

---

## Live Links & On-Chain Proof (Zero Wallet Required)

- **Live Web App (Mainnet DAG Contagion + Wallet Position Scanner + Testnet 3-DAG Keeper & 8/8 Attack Lab):** https://stellar-vigil.vercel.app
- **Demo Video (1080p Live Walkthrough):** https://youtu.be/WAqYG0ntotw
- **Source Code (MIT · 22/22 Rust tests):** https://github.com/PhucPM89/stellar-vigil
- **`VigilVault v2.0` Contract (`28,421 B` WASM · 18 exported fns):** https://stellar.expert/explorer/testnet/contract/CA4E7LD6YPW5YRBH34UKNIXIZS7MDOB4HW3XXLL35T6UCOIA7FDJS734
- **1-TX Atomic 3-Contract DeFi DAG Bump (`+229,050` ledgers across Router + Factory + Oracle in 1 TX):** https://stellar.expert/explorer/testnet/tx/9e40677f199ca946c3b31c936283cf9d9ed184bc229b96f76b2651d1d8751270
- **Live ERC-4626 Public-Good Community Co-Sponsorship (`+10 XLM`):** https://stellar.expert/explorer/testnet/tx/67f7afe7cfb1e28b236ec50e21d3af86ff5ac8501c0d67b0ce448316e69e0ff8
- **Live 20% Pro-Rata Sponsor Share Redemption (`0` stroops solvency drift):** https://stellar.expert/explorer/testnet/tx/208cbd193b3b4ca16146b49fa8235e77d8b809a68af7d8fac8c9fbfcd9427eb9
- **Live 1-TX Multi-Protocol Atomic Batch Sweep (`execute_sweep_batch([2, 3])`):** https://stellar.expert/explorer/testnet/tx/ab24f21b66adbc38908c9c1339b047734c4cec5d4420ba0765d6fc4b2ea7d11c
- **Native L1 `Operation.extendFootprintTtl` (`450,000` ledgers):** https://stellar.expert/explorer/testnet/tx/1ca0f4dd11041cd26083aca318cb48efbab3a27ca7c58731bb742b648d822a70

---

## Live Stellar Mainnet Contagion Discovered by Vigil v2.0

Every existing TTL checker inspects only a contract's own Instance/WASM TTL. By recursively parsing raw on-chain `ContractInstance` XDR storage up to depth 2 on Stellar Public Mainnet, Vigil v2.0 exposes **live archival contagion inside flagship Mainnet protocols today**:

- **Aquarius Router (`CBQDHN...6QUK`):** Self TTL looks safe at **`169.0 days`** — yet its embedded **`SwapRouter` (`CBYVP7...UBQK`) is `0.0d` ARCHIVED** (both Instance & WASM) right now on Mainnet!
- **Blend Fixed Pool (`CAJJZS...BXBD`):** Self TTL looks safe at **`31.8 days`** — yet **`Backstop → PoolFact` (`CDSYOA...4QSU`) is `0.0d` ARCHIVED** and **`BLNDTkn` has only `6.2 days`** remaining (5× shorter than the Pool)!
- **Reflector FX Oracle (`CBKGPW...CJZC`):** Self TTL is **`56.4 days`** — yet its **`retention` contract (`CBLLEW...CIZA`) has only `6.6 days`** left (8.5× shorter)!
- **Blend Backstop (`CAQQR5...3IM7`):** Its personal `StorageType::Persistent` `Balance(BLND)` entry (**`3.03M BLND`**) expires on an independent **`22.4-day`** clock separate from the token contract itself!

---

## 4 Protocol-Level Innovations

1. **Depth-2 On-Chain XDR Dependency-Graph Contagion Scanner & Whole-DAG Rescue XDR (`/api/xray/dag` + `?graph=1` SVG Badges):** Discovers every child contract + shared WASM hash recursively, computes `True Graph Survival TTL`, and generates ONE atomic `RestoreFootprint` or `ExtendFootprintTtl` XDR covering the entire endangered DAG.
2. **SEP-41 Per-User `Persistent` Position TTL Scanner (`/api/xray/wallet`):** Inspects any `G...` wallet or `C...` vault's personal persistent token balance clocks across Stellar Mainnet and builds a 1-click batched `ExtendFootprintTtl` XDR.
3. **Atomic 16-Contract DAG Keep-Alive & Multi-Protocol Batch Sweep (`VigilVault v2.0`):** `register_graph_policy` + `execute_bump` atomically extend up to 16 interdependent contracts via Protocol 30 V2 `extend_ttl_with_limits` in ONE TX; `execute_sweep_batch` sweeps up to 16 overdue policies across different protocols in 1 TX.
4. **ERC-4626 Public-Good Co-Sponsorship Escrow (`sponsor_policy` + `withdraw_sponsor`):** Permissionless community co-funding with exact scaled-share math, floor-rounded exits (`0` stroops drift), and `CannotDrainCommunityFunds` mathematically preventing policy owners from raiding community sponsors.

---

## Independent Zero-Key Verification (30 Seconds)

```bash
git clone https://github.com/PhucPM89/stellar-vigil.git
cd stellar-vigil
cargo test                                              # 22/22 Rust unit & adversarial tests
cd scripts && npm install && node verify-vigil-live.mjs # Live Testnet + Mainnet audit (0 keys)
cd ../keeper && npm install && node vigil-keeper.mjs --once # Permissionless Keeper profitability scan
```
