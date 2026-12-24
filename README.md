# Vigil — Contracts Expire. Yours Won't.

[![Live Mainnet Soroswap TTL](https://stellar-vigil.vercel.app/api/badge/CAG5LRYQ5JVEUI5TEID72EYOVX44TTUJT5BQR2J6J77FH65PCCFAJDDH?network=mainnet)](https://stellar-vigil.vercel.app)
[![Live Mainnet Blend Pool TTL](https://stellar-vigil.vercel.app/api/badge/CAJJZSGMMM3PD7N33TAPHGBUGTB43OC73HVIK2L2G6BNGGGYOSSYBXBD?network=mainnet)](https://stellar-vigil.vercel.app)
[![Live Testnet VigilTarget TTL](https://stellar-vigil.vercel.app/api/badge/CDOEQ5KYNO2BKA2NIPIDFTEIYS4RQ262VSTJ3MJ4OZ3T33KU3SF5E6D6?network=testnet)](https://stellar-vigil.vercel.app)

![Vigil Keynote Poster](docs/vigil-poster.jpg)

**Soroban State Archival X-Ray, Autonomous Protocol 30 V2 Keep-Alive Auction Vault, and 1-Click `RestoreFootprint` Resurrector for Stellar.**

Built for **Stellar Hacks: Full Orbit** on **Stellar Protocol 30 ("Bell")** (`soroban-sdk 30.1.0`, `stellar-cli 30.1.0`, `@stellar/stellar-sdk 17.5.0`).

- **Live Web App (Mainnet X-Ray + Testnet Keeper & Attack Lab — 0 Wallet Required):** https://stellar-vigil.vercel.app
- **Demo Video (1080p, Live Mainnet + Testnet Walkthrough):** https://youtu.be/WAqYG0ntotw
- **DoraHacks BUIDL (`#56239`):** https://dorahacks.io/build/56239
- **Source Code (MIT):** https://github.com/PhucPM89/stellar-vigil
- **`VigilVault` Testnet Contract (18,112 B WASM):** [`CAGN3DYMPDWAFKMQAHSAAXBE4K476EGK62Q2UM3PORVQC6AVK7NINLWC`](https://stellar.expert/explorer/testnet/contract/CAGN3DYMPDWAFKMQAHSAAXBE4K476EGK62Q2UM3PORVQC6AVK7NINLWC)
- **`VigilTargetDemo` Testnet Contract (715 B WASM):** [`CDOEQ5KYNO2BKA2NIPIDFTEIYS4RQ262VSTJ3MJ4OZ3T33KU3SF5E6D6`](https://stellar.expert/explorer/testnet/contract/CDOEQ5KYNO2BKA2NIPIDFTEIYS4RQ262VSTJ3MJ4OZ3T33KU3SF5E6D6)
- **Verified Protocol 30 V2 Cross-Contract TTL Jump (`+229,174` ledgers):** [`c349535a...1c3e`](https://stellar.expert/explorer/testnet/tx/c349535a9a874cac6dbe92a4fa583f14dc1a2cc49431776c003ede761b521c3e)
- **Verified Live Vercel 1-Click Keeper Auction Bump (`0.25 XLM` bounty):** [`4e5a2b21...2eb5`](https://stellar.expert/explorer/testnet/tx/4e5a2b21a48fc38ba05ec6a05ad78de60b596a6af6afca388db6c491fc072eb5)
- **Verified Native L1 `ExtendFootprintTtlOp` (`420,000` ledgers):** [`0bddad54...245d`](https://stellar.expert/explorer/testnet/tx/0bddad5482ba44bffed3820194e75742114cef9af58d07ae11f2e40fbad8245d)

---

## Live Product Tour (Captured from `https://stellar-vigil.vercel.app`)

| Overview & Live Mainnet Telemetry | Live Stellar Mainnet State X-Ray |
|---|---|
| ![Vigil Overview](docs/screenshots/01-hero-overview.png) | ![Mainnet X-Ray](docs/screenshots/03-mainnet-xray.png) |

| Reverse-Dutch-Auction Keeper Vault | 1-Click `RestoreFootprint` XDR Builder |
|---|---|
| ![Keeper Auction Vault](docs/screenshots/04-keeper-auction.png) | ![Restore XDR Builder](docs/screenshots/05-restore-xdr.png) |

| Live 7-Check Adversarial Attack Lab (`6 / 6 Refused`) |
|---|
| ![Live Attack Lab](docs/screenshots/06-attack-lab-live.png) |

---

## Why Vigil Exists

Unlike EVM chains where contract state persists indefinitely, **every Soroban contract instance, WASM executable, and persistent entry on Stellar has a finite Time-To-Live (TTL) and automatically archives when rent expires**.

When either a contract's **Instance** or its **WASM Code** enters State Archival:
1. Production dApps fail with `ArchivedEntry` errors.
2. Users cannot interact until someone manually constructs a valid `Operation.restoreFootprint()` envelope with exact `LedgerKey` footprints.
3. Naive keeper contracts fail because Soroban's `extend_ttl_with_limits` is a **no-op** if the target is already healthy — allowing malicious bots to farm empty bumps and drain rent reserves.

**Vigil solves the entire archival lifecycle in one protocol:**
- **Live Stellar Mainnet State X-Ray & Dynamic README Badge API (`/api/badge/[contractId]`):** Paste any Stellar Mainnet or Testnet `C...` contract to inspect live `Instance TTL`, `WASM Code TTL`, storage key count, and estimated archival date via `getLedgerEntries` (pre-loaded with 8 live Mainnet flagship protocols including Blend Fixed Pool, Reflector FX Oracle, Soroswap Factory & Router, Aquarius Router, Circle USDC SAC, XLM SAC, and an archived Mainnet sample) — plus embed a real-time SVG TTL shield badge directly into any GitHub README.
- **Autonomous Reverse-Dutch-Auction Keep-Alive Vault (`VigilVault`) + Standalone Keeper Bot (`keeper/`):** Protocols fund an XLM rent reserve once. When a contract enters its renewal window, the keeper bounty ramps linearly per overdue ledger (`min_bounty -> max_bounty`). Any permissionless operator can run `node keeper/vigil-keeper.mjs --once` (dry-run or `--live`) to simulate exact Protocol 30 L1 fees, verify positive net keeper profit (`bounty - L1_fee > 0`), and invoke `execute_bump()` via **Stellar Protocol 30's V2 `env.deployer().extend_ttl_with_limits()`** under strict on-chain cooldown, self-preserving vault TTL renewal, and CEI solvency invariants.
- **1-Click `RestoreFootprint` & `ExtendFootprintTtl` XDR Builder:** Computes exact `ContractInstance` + `ContractCode` footprints for any Mainnet or Testnet contract, simulates live Protocol 30 resource fees directly against Stellar RPC, supports optional 1-click Freighter browser signing, and outputs ready-to-sign Base64 XDR + a 1-line `stellar` CLI command.
- **Live 7-Check Adversarial Attack Lab:** 1 honest solvency control (`accepted`) + 6 live keeper-drain exploits (`6 / 6 refused` on Stellar Protocol 30 Testnet).

---

## How to Run & Verify (Zero Private Keys Required)

```bash
# 1. Clone repository
git clone https://github.com/PhucPM89/stellar-vigil.git
cd stellar-vigil

# 2. Run all 14 Rust unit & adversarial security tests
cargo test

# 3. Verify live Stellar Protocol 30 Testnet + Mainnet state independently (zero keys)
cd scripts && npm install && node verify-vigil-live.mjs

# 4. Run the standalone open-source permissionless Keeper Bot profitability scan (zero keys)
cd ../keeper && npm install && node vigil-keeper.mjs --once

# 5. Start the Next.js web application locally at http://localhost:3000
cd ../web && npm install && npm run dev
```

---

## Live On-Chain Verification Proof

| Proof | Verified On-Chain Evidence |
|---|---|
| Rust Adversarial Test Suite (`cargo test`) | **14 / 14 PASS** (0 warnings, `0.17s`) |
| Cross-Contract Protocol 30 V2 TTL Extension | `VigilTargetDemo` jumped **`#6,534,246 -> #6,763,420`** (**`+229,174` ledgers**) in TX [`c349535a...1c3e`](https://stellar.expert/explorer/testnet/tx/c349535a9a874cac6dbe92a4fa583f14dc1a2cc49431776c003ede761b521c3e) |
| Native L1 `Operation.extendFootprintTtl` | Extended `420,000` ledgers in TX [`0bddad54...245d`](https://stellar.expert/explorer/testnet/tx/0bddad5482ba44bffed3820194e75742114cef9af58d07ae11f2e40fbad8245d) |
| Exact On-Chain Solvency Invariant | `live_balance == total_accounted` (**`0` stroops drift**) |
| Live Attack Lab (Protocol 30 Testnet RPC) | **1 / 1 Control accepted · 6 / 6 Exploits refused** |

---

## Honest Limits

- **Mainnet Read / Testnet Write:** Mainnet State X-Ray and XDR Simulation query **Stellar Public Mainnet Protocol 30** live today (`https://mainnet.sorobanrpc.com`). `VigilVault` is deployed on **Stellar Protocol 30 Testnet** so judges can fire live keeper bumps and Attack Lab simulations with zero Mainnet XLM cost; the identical 18,112-byte WASM deploys cleanly to Mainnet.
- **Persistent Map Key Scope:** Cross-contract `env.deployer().extend_ttl_with_limits` renews any target contract's Instance, WASM Code, and executable references; individual custom persistent map entries remain contract-scoped and are handled via Vigil's L1 `RestoreFootprint` / `ExtendFootprintTtl` XDR Builder.
