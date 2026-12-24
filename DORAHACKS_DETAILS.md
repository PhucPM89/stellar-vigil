# Vigil — Contracts Expire. Yours Won't.

**Autonomous Soroban State Archival X-Ray, Protocol 30 V2 Keep-Alive Auction Vault, and 1-Click `RestoreFootprint` Builder for Stellar.**

Built natively on **Stellar Protocol 30 ("Bell")** (`soroban-sdk 30.1.0`, `stellar-cli 30.1.0`, `@stellar/stellar-sdk 17.5.0`).

---

## Live Links & On-Chain Proof (Zero Wallet Required)

- **Live Web App (Mainnet X-Ray + Testnet Keeper & Attack Lab):** https://stellar-vigil.vercel.app
- **Demo Video (1080p Live Walkthrough):** https://youtu.be/WAqYG0ntotw
- **Source Code (MIT, reproducible build):** https://github.com/PhucPM89/stellar-vigil
- **VigilVault Testnet Contract (`18,112 B` WASM):** https://stellar.expert/explorer/testnet/contract/CAGN3DYMPDWAFKMQAHSAAXBE4K476EGK62Q2UM3PORVQC6AVK7NINLWC
- **VigilTargetDemo Protected Contract (`715 B` WASM):** https://stellar.expert/explorer/testnet/contract/CDOEQ5KYNO2BKA2NIPIDFTEIYS4RQ262VSTJ3MJ4OZ3T33KU3SF5E6D6
- **Protocol 30 V2 Cross-Contract TTL Jump (`+229,174` ledgers):** https://stellar.expert/explorer/testnet/tx/c349535a9a874cac6dbe92a4fa583f14dc1a2cc49431776c003ede761b521c3e
- **Live 1-Click Vercel Keeper Bump (`0.25 XLM` bounty):** https://stellar.expert/explorer/testnet/tx/4e5a2b21a48fc38ba05ec6a05ad78de60b596a6af6afca388db6c491fc072eb5
- **Native L1 `ExtendFootprintTtlOp` (`420,000` ledgers):** https://stellar.expert/explorer/testnet/tx/0bddad5482ba44bffed3820194e75742114cef9af58d07ae11f2e40fbad8245d

---

## The Problem

Unlike EVM chains where contract state persists forever, **every Soroban contract instance, WASM executable, and persistent storage entry on Stellar has a finite Time-To-Live (TTL) and silently archives when rent expires.**

When either a contract's **Instance** or **WASM Code** enters State Archival:
1. Production dApps break with `ArchivedEntry` failures.
2. Users cannot interact until an engineer manually builds a valid `Operation.restoreFootprint()` envelope with exact `LedgerKey` footprints.
3. Naive keeper contracts fail because Soroban's `extend_ttl_with_limits()` is a **silent no-op** if TTL is already healthy — allowing malicious bots to farm empty bumps and drain rent reserves.

---

## What Vigil Ships Today

1. **Live Stellar Mainnet State X-Ray + Embeddable SVG Badge API (`/api/badge/[contractId]`):**
   Queries Stellar Mainnet Protocol 30 RPC (`getLedgerEntries`) directly for any `C...` contract — pre-loaded with 8 live Mainnet flagship contracts (Blend Fixed Pool, Reflector FX Oracle, Soroswap Factory & Router, Aquarius Router, Circle USDC SAC, Native XLM SAC, and an archived Mainnet sample) — reporting real `Instance TTL`, `WASM Code TTL`, storage key count, archival ETA, and a live embeddable SVG shield badge for any Stellar team's GitHub README.
2. **Protocol 30 V2 Keep-Alive Auction Vault (`VigilVault`) + Open-Source Permissionless Keeper Daemon (`keeper/`):**
   Protocols deposit XLM rent reserves into `VigilVault` once. When a policy reaches its renewal ledger, the keeper bounty ramps linearly per overdue ledger (`min_bounty -> max_bounty`). Any operator can run `node keeper/vigil-keeper.mjs --once` to scan active policies, simulate exact Protocol 30 L1 fees, verify positive net keeper profit (`bounty - L1_fee > 0`), and invoke `execute_bump()` using Protocol 30's V2 host functions (`extend_ttl_with_limits`, `extend_ttl_for_contract_instance_with_limits`, `extend_ttl_for_code_with_limits`) protected by a deterministic `next_eligible_ledger` anti-farming cooldown, self-preserving vault TTL renewal, and strict Checks-Effects-Interactions solvency accounting (`0` stroops drift).
3. **1-Click `RestoreFootprint` & `ExtendFootprintTtl` XDR Builder:**
   Computes exact `ContractInstance` + `ContractCode` footprints for any Mainnet or Testnet contract, simulates real Protocol 30 resource fees live against Stellar RPC, supports optional 1-click Freighter browser signing, and outputs ready-to-sign Base64 XDR + a 1-line `stellar` CLI command.
4. **Live 7-Check Adversarial Attack Lab (`/attacks`):**
   Executes 1 honest solvency control (`accepted`) and 6 live keeper-drain exploits against deployed `VigilVault` on Stellar Protocol 30 Testnet (`6 / 6 refused`, `0` stolen stroops): early no-op spam (`#10`), paused-policy drain (`#2`), underfunded insolvency (`#9`), unauthorized withdrawal (`#1`), self-loop rent farming (`#12`), and non-existent policy probe (`#7`).

---

## Independent Verification (Zero Private Keys Required)

```bash
git clone https://github.com/PhucPM89/stellar-vigil.git
cd stellar-vigil

# 14/14 Rust unit + adversarial security tests (0 warnings)
cargo test

# Live independent audit of Stellar Protocol 30 Testnet + Mainnet state (0 keys)
cd scripts && npm install && node verify-vigil-live.mjs
```

---

## Honest Boundaries

- **Mainnet Read / Testnet Write:** State X-Ray and XDR Fee Simulation run live against **Stellar Public Mainnet Protocol 30** today (`https://mainnet.sorobanrpc.com`). `VigilVault` is deployed on **Stellar Protocol 30 Testnet** so anyone can fire real keeper bumps and Attack Lab simulations at zero Mainnet XLM cost; the identical `18,112 B` WASM deploys unchanged to Mainnet.
- **Persistent Map Key Scope:** Cross-contract `extend_ttl_with_limits` renews any target's Instance and WASM Code; custom per-contract persistent map entries remain contract-scoped and are handled via Vigil's L1 `RestoreFootprint` / `ExtendFootprintTtl` XDR Builder.
