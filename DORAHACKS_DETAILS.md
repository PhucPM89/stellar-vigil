# Vigil v5.0 — First Zero-Oracle Post-Expiry Liveness-Probe Survival Protocol & Mainnet DAG Contagion X-Ray on Stellar Protocol 30

> **"A healthy contract TTL can hide dead persistent storage keys. Vigil catches Mainnet DAG archival at 0 days and proves persistent key survival with ZERO oracles."**

- **Live Production App:** https://stellar-vigil.vercel.app
- **Demo Video (1080p Toret Dynamic Walkthrough):** https://youtu.be/C7mzrAtQR4M
- **GitHub Repository:** https://github.com/PhucPM89/stellar-vigil
- **Verified Proof Totals:** **32/32** Rust unit tests PASS (`0` warnings) · **12/12** Live Attack Lab PASS · **6** Live Protocol 30 Contracts · **0 stroops** solvency drift

---

## v5.0 First-Principles Breakthroughs (Red-Team Hardened)

1. **Zero-Oracle Post-Expiry Liveness-Probe Survival & Resurrection Oracle for Persistent Storage Keys (`contracts/vigil_resurrection`):**
   - Contract `VigilSurvivalOracle` (`CDDRTJ2ZW23YHY3BIG6W5GVZSJMIPUVM3EZMWBZBEIP75BLYTWEA53E2`, `22,184 B` optimized WASM).
   - Solves Soroban State Archival's #1 unsolved blind spot: Soroban storage isolation forbids Contract A from inspecting Contract B's `live_until_ledger`, letting critical Persistent keys (pool reserves, user balances) silently archive even when the contract instance looks healthy.
   - Vigil locks a survival/resurrection bounty for ANY immutable Soroban contract + `probe_fn` until `unlock_ledger = L_expire + 1`. Past `unlock_ledger`, invoking `env.invoke_contract(&target, &probe_fn, ...)` physically traps (`ArchivedEntry`) at the Soroban Host unless a keeper genuinely paid `ExtendFootprintTtl`/`RestoreFootprint` for BOTH the contract AND its persistent keys!
   - **Red-Team Hardened:** Strict Checks-Effects-Interactions (`claimed = true` + commit deletion BEFORE external invoke) + instance `ReentrancyLock` (proven against a malicious reentrant probe contract in `test_02`), `TokenTargetForbidden` guard, `(network_id, contract_address)` Anti-MEV Commit-Claim, and `reclaim_expired_bounty` sponsor safety net.
   - **Live On-Chain Proof (Ledger `#6436847`):** Verified live survival against `VigilVault` and paid **3.00 XLM** keeper bounty for **`0.00345 XLM`** (`minResourceFee = 34,507 stroops`) — TX [`b4c9baeb...4cc6439e`](https://stellar.expert/explorer/testnet/tx/b4c9baeb7018aba961653e8210a808aa9d5c3d89dd3cb9a7a3063e024cc6439e).
2. **Live Mainnet DAG Contagion X-Ray + Personal SEP-41 Persistent TTL Scanner + 1-Click Whole-DAG Restore XDR:**
   - Audits real **Stellar Mainnet** DeFi dependency graphs live (catching Aquarius `SwapRouter` at `0d` and Blend `PoolFactory` at `0d` behind healthy parent contracts, plus personal Blend Backstop `3.03M BLND` persistent positions) and generates ready-to-sign `ExtendFootprintTtl` / `RestoreFootprint` XDR transactions.
3. **Bonded SLA Watchtower Slashing + Native `VigilGuardAccount::__check_auth` + 3-Contract Atomic DAG Keep-Alive:**
   - `VigilVault` (`CDNOFNPAYKTA4FLKH6TEH3LRK4IZNIUTUYQWEF42ATIFQOFXKOXYLFTX`, `36,695 B`) + `VigilGuardAccount` (`CAU2ED4I6VLQXS2BQQSQMFZ6FWBFGZSATFKFGJ2VRZMN36KUEXIVUH63`, `7,538 B`) + 3 live DAG demo targets (`CA4WMOPA...G7UQ`, `CA5IBY6S...NZWL`, `CDKXZX72...CHDJ`).
   - Keepers stake XLM collateral underwriting SLA; breaching triggers 40% slashing (+50% rescuer bonus, +50% auto-refill into policy budget), while `VigilGuardAccount::__check_auth` atomically halts unsafe spends (`DependencyArchivalRisk`) if dependencies face archival.

## Additional Verified Live Protocol 30 Testnet Proofs
- **LIVE SLA Breach Rescue & 40% Keeper Stake Slash (+2 XLM Rescuer + 2 XLM Auto-Refill, Ledger `#6433519`):** https://stellar.expert/explorer/testnet/tx/da14ec9cabf941f1b3bbb73dc5867c7c93bc045d11fbb4528a8cb49a0b739a1b
- **Atomic 3-Contract DAG TTL Bump (+229,049 Ledgers × 3 in 1 TX, Ledger `#6433505`):** https://stellar.expert/explorer/testnet/tx/86f561173cc7b5048aaa17dc9e2bad5898cee3bb06432fd683884ce3894a1ac3
- **1-TX Atomic Multi-Protocol Batch Sweep (Ledger `#6433510`):** https://stellar.expert/explorer/testnet/tx/4a481564b7157fc326179b8e4f4b0b15caf4550ffe2a24a077723d1a2877106e

## Verification Suite
- `cargo test --workspace` → **32/32 PASS** (`29` `vigil_vault` + `1` `vigil_guard_account` + `2` `vigil_resurrection` including malicious cross-contract reentrancy test, `0` warnings)
- Live Production Attack Lab (`https://stellar-vigil.vercel.app`) → **12/12 PASS** (`1` control + `11/11` exploits refused)
- Exact Solvency Invariant → **`60.7468572 / 60.7468572 XLM`** (`VigilVault`) & **`0 / 0 XLM`** settled (`VigilSurvivalOracle`), **`0` stroops drift**
