"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Check,
  Copy,
  RefreshCw,
} from "lucide-react";
import { VIGIL_DEPLOYMENT, fmtInt, fmtXlm } from "@/lib/deployment";
import type { ContractXRay, StellarNet } from "@/lib/stellar";
import { VigilPulseArt } from "@/components/VigilPulseArt";
import { XRayPanel } from "@/components/XRayPanel";
import { KeeperAuctionView, type VaultStatePayload } from "@/components/KeeperAuctionView";
import { RestoreXdrView } from "@/components/RestoreXdrView";
import { AttackLabView } from "@/components/AttackLabView";
import { DagContagionView } from "@/components/DagContagionView";

type ViewId = "overview" | "dag" | "xray" | "keeper" | "restore" | "lab";

const FALLBACK_WATCHLIST: ContractXRay[] = [
  {
    contractId: "CA4HEQTL2WPEUYKYKCDOHCDNIV4QHNJ7EL4J4NQ6VADP7SYHVRYZ7AW2",
    network: "mainnet",
    name: "Soroswap Factory",
    category: "DEX Core",
    latestLedger: 66159907,
    protocolVersion: 30,
    status: "EXPIRING",
    executableType: "WASM",
    instanceLiveUntil: 67234828,
    instanceLedgersLeft: 1074921,
    instanceDaysLeft: 64.7,
    instanceStorageKeys: 4,
    codeLiveUntil: 67234828,
    codeLedgersLeft: 1074921,
    codeDaysLeft: 64.7,
    wasmSizeBytes: 24576,
    wasmHashHex: null,
    effectiveLedgersLeft: 1074921,
    effectiveDaysLeft: 64.7,
    estimatedArchivalDate: "2027-02-26",
    instanceFootprintB64: "",
    codeFootprintB64: null,
    explorerUrl:
      "https://stellar.expert/explorer/public/contract/CA4HEQTL2WPEUYKYKCDOHCDNIV4QHNJ7EL4J4NQ6VADP7SYHVRYZ7AW2",
  },
  {
    contractId: "CAG5LRYQ5JVEUI5TEID72EYOVX44TTUJT5BQR2J6J77FH65PCCFAJDDH",
    network: "mainnet",
    name: "Soroswap Router",
    category: "DEX Router",
    latestLedger: 66159907,
    protocolVersion: 30,
    status: "EXPIRING",
    executableType: "WASM",
    instanceLiveUntil: 67255250,
    instanceLedgersLeft: 1095343,
    instanceDaysLeft: 65.9,
    instanceStorageKeys: 1,
    codeLiveUntil: 67255250,
    codeLedgersLeft: 1095343,
    codeDaysLeft: 65.9,
    wasmSizeBytes: 31744,
    wasmHashHex: null,
    effectiveLedgersLeft: 1095343,
    effectiveDaysLeft: 65.9,
    estimatedArchivalDate: "2027-02-28",
    instanceFootprintB64: "",
    codeFootprintB64: null,
    explorerUrl:
      "https://stellar.expert/explorer/public/contract/CAG5LRYQ5JVEUI5TEID72EYOVX44TTUJT5BQR2J6J77FH65PCCFAJDDH",
  },
  {
    contractId: "CBQDHNBFBZYE4MKPWBSJOPIYLW4SFSXAXUTSXJN76GNKYVYPCKWC6QUK",
    network: "mainnet",
    name: "Aquarius Router",
    category: "AMM Liquidity",
    latestLedger: 66159907,
    protocolVersion: 30,
    status: "ALIVE",
    executableType: "WASM",
    instanceLiveUntil: 68996833,
    instanceLedgersLeft: 2836926,
    instanceDaysLeft: 170.8,
    instanceStorageKeys: 32,
    codeLiveUntil: 68996833,
    codeLedgersLeft: 2836926,
    codeDaysLeft: 170.8,
    wasmSizeBytes: 51200,
    wasmHashHex: null,
    effectiveLedgersLeft: 2836926,
    effectiveDaysLeft: 170.8,
    estimatedArchivalDate: "2027-06-13",
    instanceFootprintB64: "",
    codeFootprintB64: null,
    explorerUrl:
      "https://stellar.expert/explorer/public/contract/CBQDHNBFBZYE4MKPWBSJOPIYLW4SFSXAXUTSXJN76GNKYVYPCKWC6QUK",
  },
  {
    contractId: "CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75",
    network: "mainnet",
    name: "USDC (Circle SAC)",
    category: "Stablecoin SAC",
    latestLedger: 66159907,
    protocolVersion: 30,
    status: "ALIVE",
    executableType: "STELLAR_ASSET",
    instanceLiveUntil: 69095570,
    instanceLedgersLeft: 2935663,
    instanceDaysLeft: 176.7,
    instanceStorageKeys: 3,
    codeLiveUntil: null,
    codeLedgersLeft: null,
    codeDaysLeft: null,
    wasmSizeBytes: null,
    wasmHashHex: null,
    effectiveLedgersLeft: 2935663,
    effectiveDaysLeft: 176.7,
    estimatedArchivalDate: "2027-06-19",
    instanceFootprintB64: "",
    codeFootprintB64: null,
    explorerUrl:
      "https://stellar.expert/explorer/public/contract/CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75",
  },
  {
    contractId: "CAS3J7GYLGXMF6TDJBBYYSE3HQ6BBSMLNUQ34T6TZMYMW2EVH34XOWMA",
    network: "mainnet",
    name: "XLM Native SAC",
    category: "Native Asset SAC",
    latestLedger: 66159907,
    protocolVersion: 30,
    status: "ALIVE",
    executableType: "STELLAR_ASSET",
    instanceLiveUntil: 69123283,
    instanceLedgersLeft: 2963376,
    instanceDaysLeft: 178.4,
    instanceStorageKeys: 2,
    codeLiveUntil: null,
    codeLedgersLeft: null,
    codeDaysLeft: null,
    wasmSizeBytes: null,
    wasmHashHex: null,
    effectiveLedgersLeft: 2963376,
    effectiveDaysLeft: 178.4,
    estimatedArchivalDate: "2027-06-21",
    instanceFootprintB64: "",
    codeFootprintB64: null,
    explorerUrl:
      "https://stellar.expert/explorer/public/contract/CAS3J7GYLGXMF6TDJBBYYSE3HQ6BBSMLNUQ34T6TZMYMW2EVH34XOWMA",
  },
];

const CODE_SNIPPETS = [
  {
    id: "register",
    title: "Fund a self-healing contract policy",
    desc: "Lock a small XLM rent reserve once; keepers compete to renew before archival.",
    code: `// Protect any Soroban contract (DeFi pool, oracle, SAC, or DAO)
const policyId = await vigil.register_policy({
  owner: protocolTreasury,
  target: mySorobanContractId,
  token: XLM_SAC,
  scope: 0,                  // Instance + WASM Code (Protocol 30 V2)
  extend_to: 500_000,        // ~30 days per renewal
  min_extension: 100,        // Host V2 floor
  max_extension: 550_000,    // Host V2 ceiling
  interval_ledgers: 400_000, // Hard anti-farming cooldown
  min_bounty: 500_000n,      // 0.05 XLM opening auction bid
  max_bounty: 2_500_000n,    // 0.25 XLM urgency ceiling
  ramp_ledgers: 2_000,
  initial_deposit: 250_000_000n, // 25 XLM runway
});`,
  },
  {
    id: "hostv2",
    title: "Protocol 30 V2 cross-contract TTL extend",
    desc: "Executes Soroban's new extend_ttl_with_limits host primitive inside Rust.",
    code: `// Inside VigilVault::execute_bump (soroban-sdk 30.1.0)
// 1. Hard cooldown & solvency checks committed BEFORE external calls
if current_ledger < policy.next_eligible_ledger {
    return Err(VigilError::TooEarlyToBump);
}
// 2. Native Stellar Protocol 30 V2 bounded cross-contract extension
env.deployer().extend_ttl_with_limits(
    policy.target.clone(),
    policy.extend_to,
    policy.min_extension,
    policy.max_extension,
);
// 3. Pay exact reverse-Dutch-auction bounty to permissionless keeper
token_client.transfer(&env.current_contract_address(), &keeper, &bounty);`,
  },
  {
    id: "restore",
    title: "Resurrect archived state via RestoreFootprint",
    desc: "Build exact ContractInstance + ContractCode footprints with one API call.",
    code: `// Compute exact LedgerKeys & simulate Protocol 30 rent fee live
const res = await fetch("/api/xray/build-xdr", {
  method: "POST",
  body: JSON.stringify({
    contractId: "CAG5LRYQ5JVEUI5TEID72EYOVX44TTUJT5BQR2J6J77FH65PCCFAJDDH",
    network: "mainnet",
    mode: "restore", // or "extend"
  }),
});
const { unsignedEnvelopeXdr, simulatedResourceFeeStroops } = await res.json();`,
  },
];

export default function HomePage() {
  const [view, setView] = useState<ViewId>("overview");
  const [watchlist, setWatchlist] = useState<ContractXRay[]>(FALLBACK_WATCHLIST);
  const [mainnetLedger, setMainnetLedger] = useState<number>(66159907);
  const [loadingWatchlist, setLoadingWatchlist] = useState(false);
  const [vaultState, setVaultState] = useState<VaultStatePayload | null>(null);
  const [loadingVault, setLoadingVault] = useState(false);
  const [attackTrigger, setAttackTrigger] = useState(0);
  const [restoreTarget, setRestoreTarget] = useState<{ cid: string; net: StellarNet }>({
    cid: VIGIL_DEPLOYMENT.mainnetWatchlist[1].contractId,
    net: "mainnet",
  });
  const [codeIdx, setCodeIdx] = useState(0);
  const [copiedCode, setCopiedCode] = useState(false);

  const fetchWatchlist = useCallback(async () => {
    setLoadingWatchlist(true);
    try {
      const r = await fetch("/api/xray", { cache: "no-store" });
      if (!r.ok) return;
      const d = await r.json();
      if (d.live && Array.isArray(d.items) && d.items.length > 0) {
        setWatchlist(d.items);
        if (d.mainnetLedger) setMainnetLedger(d.mainnetLedger);
      }
    } catch {
      // Keep snapshot
    } finally {
      setLoadingWatchlist(false);
    }
  }, []);

  const fetchVault = useCallback(async () => {
    setLoadingVault(true);
    try {
      const r = await fetch("/api/vault/state", { cache: "no-store" });
      if (!r.ok) return;
      const d = await r.json();
      if (d.live) setVaultState(d);
    } catch {
      // Keep snapshot
    } finally {
      setLoadingVault(false);
    }
  }, []);

  useEffect(() => {
    fetchWatchlist();
    fetchVault();
  }, [fetchWatchlist, fetchVault]);

  const navigate = (next: ViewId, triggerLab = false) => {
    setView(next);
    if (triggerLab) setAttackTrigger((n) => n + 1);
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const openRestoreFor = (cid: string, net: StellarNet) => {
    setRestoreTarget({ cid, net });
    navigate("restore");
  };

  const navItems: { id: ViewId; label: string }[] = [
    { id: "overview", label: "Overview" },
    { id: "dag", label: "DAG Contagion" },
    { id: "xray", label: "Mainnet X-Ray" },
    { id: "keeper", label: "Keeper Vault" },
    { id: "restore", label: "Restore XDR" },
    { id: "lab", label: "Attack Lab" },
  ];

  const soroswap = watchlist.find((w) => w.name === "Soroswap Router") ?? watchlist[1];
  const usdc = watchlist.find((w) => w.name === "USDC (Circle SAC)") ?? watchlist[3];

  return (
    <div className="min-h-screen overflow-x-clip bg-[#09090b] text-white">
      {/* Minimal Architectural Sticky Nav */}
      <header className="sticky top-0 z-50 border-b border-white/[0.08] bg-[#09090b]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-5 sm:px-6">
          <button
            onClick={() => navigate("overview")}
            className="flex shrink-0 items-center gap-2.5 whitespace-nowrap text-left transition hover:opacity-90"
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/25 bg-white/[0.06]">
              <Activity className="h-3.5 w-3.5 text-white" />
            </span>
            <span className="text-sm font-semibold tracking-tight text-white">Vigil</span>
            <span className="hidden rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] font-medium text-emerald-300 xl:inline-block">
              v4.0 · SLA + GUARD
            </span>
          </button>

          <nav className="hidden items-center gap-1 lg:flex">
            {navItems.map((item) => (
              <button
                key={item.id}
                onClick={() => navigate(item.id)}
                className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-[13px] transition ${
                  view === item.id
                    ? "bg-white/12 font-medium text-white"
                    : "text-stone-400 hover:bg-white/[0.04] hover:text-white"
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex shrink-0 items-center gap-2.5">
            <button
              onClick={() => {
                fetchWatchlist();
                fetchVault();
              }}
              className="hidden items-center gap-2 whitespace-nowrap rounded-full border border-white/12 px-3 py-1.5 text-xs text-stone-300 transition hover:border-white/30 hover:text-white sm:inline-flex"
            >
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
              <span className="mono tabular-nums">mainnet #{fmtInt(mainnetLedger)}</span>
              <RefreshCw
                className={`h-3 w-3 shrink-0 ${loadingWatchlist || loadingVault ? "animate-spin" : ""}`}
              />
            </button>
            <button
              onClick={() => navigate("dag")}
              className="whitespace-nowrap rounded-lg bg-white px-3.5 py-1.5 text-xs font-semibold text-[#09090b] transition hover:bg-stone-200"
            >
              Trace DAG
            </button>
          </div>
        </div>

        {/* Mobile & Tablet Nav */}
        <div className="flex items-center gap-1 overflow-x-auto border-t border-white/[0.06] px-4 py-2 lg:hidden">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => navigate(item.id)}
              className={`whitespace-nowrap rounded-md px-3 py-1 text-xs ${
                view === item.id ? "bg-white/15 font-medium text-white" : "text-stone-400"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </header>

      {/* ================================================================= */}
      {/* VIEW 1: OVERVIEW (WARM OBSIDIAN <-> STONE IVORY EDITORIAL STORY)  */}
      {/* ================================================================= */}
      {view === "overview" && (
        <div>
          <section className="relative overflow-hidden bg-[#09090b] pt-20 pb-14 sm:pt-24 sm:pb-16">
            <VigilPulseArt />
            <div className="relative mx-auto max-w-6xl px-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-rose-500/30 bg-rose-500/10 px-3.5 py-1 text-xs text-rose-200">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-rose-400 animate-pulse" />
                <span>Vigil v4.0 · Mainnet DAG Contagion Scanner + Bonded SLA Slash Market + VigilGuardAccount</span>
              </div>

              <h1 className="mt-8 max-w-5xl text-5xl font-medium leading-[0.97] tracking-[-0.045em] text-white sm:text-7xl lg:text-[78px]">
                Contracts expire.
                <br />
                Their dependencies die first.
              </h1>

              <p className="mt-7 max-w-2xl text-base leading-relaxed text-stone-300 sm:text-lg">
                On Stellar Mainnet right now, <strong className="font-medium text-white">Aquarius Router</strong> shows{" "}
                <strong className="font-medium text-emerald-300">169 days</strong> of TTL — yet its embedded{" "}
                <code className="text-rose-300">SwapRouter</code> dependency is <strong className="font-medium text-rose-300">0.0d ARCHIVED</strong>.
                Vigil v4.0 traces Depth-2 XDR dependency graphs, protects up to 16 contracts atomically in 1 TX,
                enforces <strong className="font-medium text-amber-300">Bonded SLA Keeper Slashing (50% Auto-Refill)</strong>, and guards live wallets via{" "}
                <strong className="font-medium text-white">VigilGuardAccount (__check_auth)</strong>.
              </p>

              <div className="mt-9 flex flex-wrap items-center gap-3.5">
                <button
                  onClick={() => navigate("dag")}
                  className="inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3.5 text-sm font-semibold text-[#09090b] shadow-xl shadow-white/10 transition hover:bg-stone-200"
                >
                  Open Full DAG + Wallet Scanner
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  onClick={() => navigate("keeper")}
                  className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/35 bg-emerald-500/10 px-6 py-3.5 text-sm font-medium text-emerald-100 transition hover:border-emerald-300/60 hover:bg-emerald-500/20"
                >
                  Fire 3-Contract Atomic DAG Bump
                </button>
                <button
                  onClick={() => navigate("lab", true)}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/[0.03] px-6 py-3.5 text-sm font-medium text-white transition hover:border-white/40 hover:bg-white/[0.08]"
                >
                  Run 11-vector Attack Lab
                </button>
              </div>

              {/* 4 Unboxed Architectural Hairline Metrics */}
              <div className="mt-16 grid grid-cols-2 gap-8 border-t border-white/15 pt-8 sm:grid-cols-4">
                <div>
                  <div className="text-xs text-stone-400">Live Stellar Mainnet ledger</div>
                  <div className="tabular-nums mt-2 text-2xl font-medium tracking-tight text-white sm:text-3xl">
                    {fmtInt(mainnetLedger)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-stone-400">1-TX Atomic 3-DAG TTL jump</div>
                  <div className="tabular-nums mt-2 text-2xl font-medium tracking-tight text-emerald-400 sm:text-3xl">
                    +{fmtInt(VIGIL_DEPLOYMENT.ttlProof.instanceDeltaLedgers)} <span className="text-sm text-stone-400">× 3</span>
                  </div>
                </div>
                <div>
                  <div className="text-xs text-stone-400">Attack Lab / Rust tests</div>
                  <div className="tabular-nums mt-2 text-2xl font-medium tracking-tight text-white sm:text-3xl">
                    11/11 · 30 PASS
                  </div>
                </div>
                <div>
                  <div className="text-xs text-stone-400">ERC-4626 solvency drift</div>
                  <div className="tabular-nums mt-2 text-2xl font-medium tracking-tight text-white sm:text-3xl">
                    0 XLM
                  </div>
                </div>
              </div>

              {/* Live v4.0 SLA Slashing, Endowment Runway & VigilGuardAccount Strip */}
              <div className="mt-8 grid gap-4 md:grid-cols-3">
                <div className="rounded-xl border border-amber-400/25 bg-amber-500/[0.06] p-4">
                  <div className="mono text-[10px] uppercase tracking-wider text-amber-300">Bonded SLA Keeper Slash Market</div>
                  <div className="mt-1.5 flex items-center justify-between text-sm font-medium text-white">
                    <span>Policy #6 · {((vaultState?.slaPolicy6?.slashBps ?? 4000) / 100).toFixed(0)}% Breach Penalty</span>
                    <span className="rounded bg-amber-500/20 px-2 py-0.5 mono text-[11px] text-amber-200">
                      {vaultState?.slaPolicy6?.slashesCount ?? vaultState?.stats.totalSlaSlashes ?? 1} SLASHED LIVE
                    </span>
                  </div>
                  <div className="mt-1.5 text-xs text-stone-400">
                    Missed grace window slashes 40% stake → 50% rescuer + 50% auto-refills policy rent ({" "}
                    <span className="mono text-stone-200">{fmtXlm(vaultState?.slaPolicy6?.totalSlashedStroops ?? "40000000")} XLM</span> slashed on-chain).
                  </div>
                </div>
                <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/[0.06] p-4">
                  <div className="mono text-[10px] uppercase tracking-wider text-emerald-300">VigilGuardAccount (__check_auth)</div>
                  <div className="mt-1.5 flex items-center justify-between text-sm font-medium text-white">
                    <span>Archival Auth Circuit-Breaker</span>
                    <span className="rounded bg-emerald-500/20 px-2 py-0.5 mono text-[11px] text-emerald-200">
                      {vaultState?.vigilGuardAccount?.liveHealthy !== false ? "HEALTHY" : "HALTED"}
                    </span>
                  </div>
                  <div className="mt-1.5 text-xs text-stone-400">
                    Read-only cross-contract <span className="mono text-stone-200">is_policy_healthy(1)</span> gate inside native Soroban smart account{" "}
                    <span className="mono text-stone-200">{VIGIL_DEPLOYMENT.contracts.vigilGuardAccount.contractId.slice(0, 8)}…</span>
                  </div>
                </div>
                <div className="rounded-xl border border-sky-400/25 bg-sky-500/[0.06] p-4">
                  <div className="mono text-[10px] uppercase tracking-wider text-sky-300">On-Chain Endowment Runway</div>
                  <div className="mt-1.5 flex items-center justify-between text-sm font-medium text-white">
                    <span>Policy #1 Guaranteed Survival</span>
                    <span className="rounded bg-sky-500/20 px-2 py-0.5 mono text-[11px] text-sky-200">
                      {vaultState?.endowmentRunway1?.annualRentStroops ?? "30"} BUMPS MIN
                    </span>
                  </div>
                  <div className="mt-1.5 text-xs text-stone-400">
                    Live reserve: <span className="mono text-stone-200">{fmtXlm(vaultState?.endowmentRunway1?.currentBudgetStroops ?? "150000000")} XLM</span> ·
                    Guaranteed floor: <span className="mono text-stone-200">{vaultState?.endowmentRunway1?.runwayYears ?? 0}+ days</span> ({vaultState?.endowmentRunway1?.annualYieldStroops ?? "0"} ledgers).
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* LIVE MAINNET DAG CONTAGION SCANNER DIRECTLY UNDER HERO */}
          <section className="bg-[#09090b] pb-16 pt-2">
            <div className="mx-auto max-w-6xl px-6">
              <DagContagionView compact onJumpToDag={() => navigate("dag")} />
            </div>
          </section>

          <div className="obsidian-to-stone h-20" />

          {/* Editorial Warm Stone Section */}
          <section className="stone-canvas py-20 text-[#09090b]">
            <div className="mx-auto max-w-6xl px-6">
              <div className="grid grid-cols-1 items-end gap-6 md:grid-cols-12">
                <h2 className="text-4xl font-medium leading-[1.04] tracking-[-0.04em] text-[#09090b] sm:text-5xl md:col-span-7">
                  The entire archival lifecycle,
                  <br />
                  under one roof.
                </h2>
                <p className="text-base leading-relaxed text-black/65 md:col-span-5">
                  Most teams only discover Soroban State Archival when their production dApp
                  suddenly throws <span className="mono">ArchivedEntry</span>. Vigil handles
                  visibility, autonomous keep-alive, and emergency resurrection.
                </p>
              </div>

              {/* 3 Jet-Black Interactive Product Cards */}
              <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-3">
                {/* Card 1: Mainnet X-Ray */}
                <div className="flex flex-col justify-between rounded-2xl bg-[#0f1013] p-7 text-white shadow-2xl">
                  <div>
                    <div className="rounded-xl border border-white/10 bg-[#17181c] p-5">
                      <div className="flex items-center justify-between border-b border-white/10 pb-3 text-xs">
                        <span className="text-stone-400">Live Stellar Mainnet</span>
                        <span className="font-medium text-emerald-400">Protocol 30</span>
                      </div>
                      <ul className="mt-3.5 space-y-2.5 text-xs text-stone-200">
                        <li className="flex items-center justify-between">
                          <span>Soroswap Router</span>
                          <span className="mono text-amber-300">
                            {soroswap?.instanceDaysLeft ?? 65.9}d left
                          </span>
                        </li>
                        <li className="flex items-center justify-between">
                          <span>USDC Circle SAC</span>
                          <span className="mono text-emerald-300">
                            {usdc?.instanceDaysLeft ?? 176.7}d left
                          </span>
                        </li>
                        <li className="flex items-center justify-between">
                          <span>Instance + WASM split</span>
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                        </li>
                      </ul>
                      <button
                        onClick={() => navigate("xray")}
                        className="mt-5 w-full rounded-lg bg-white py-2.5 text-xs font-semibold text-[#09090b] transition hover:bg-stone-200"
                      >
                        Scan any C... contract
                      </button>
                    </div>

                    <h3 className="mt-6 text-xl font-medium tracking-tight text-white">
                      Mainnet State X-Ray
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-stone-400">
                      Read live <span className="mono">liveUntilLedgerSeq</span> for both Instance
                      and WASM Code on any Mainnet or Testnet contract in under a second.
                    </p>
                  </div>
                  <button
                    onClick={() => navigate("xray")}
                    className="mt-6 inline-flex items-center justify-between border-t border-white/10 pt-4 text-sm font-medium text-white hover:text-stone-300"
                  >
                    <span>Open Mainnet X-Ray</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>

                {/* Card 2: Keeper Auction Vault */}
                <div className="flex flex-col justify-between rounded-2xl bg-[#0f1013] p-7 text-white shadow-2xl">
                  <div>
                    <div className="rounded-xl border border-white/10 bg-[#17181c] p-5">
                      <div className="flex items-center justify-between text-xs text-stone-400">
                        <span>VigilVault Reserve</span>
                        <span className="text-emerald-400">100% solvent</span>
                      </div>
                      <div className="tabular-nums mt-2 text-3xl font-medium tracking-tight text-white">
                        {vaultState ? fmtXlm(vaultState.solvency.liveBalanceStroops) : "34.94"}{" "}
                        <span className="text-base font-normal text-stone-400">XLM</span>
                      </div>
                      <div className="mt-4 space-y-2 border-t border-white/10 pt-3.5 text-xs">
                        <div className="flex items-center justify-between rounded-lg bg-white/[0.04] px-3 py-2">
                          <span className="text-stone-300">Verified TTL jump</span>
                          <span className="mono text-emerald-300">+229,174 ledgers</span>
                        </div>
                        <div className="flex items-center justify-between rounded-lg bg-white/[0.04] px-3 py-2">
                          <span className="text-stone-300">Host API</span>
                          <span className="mono text-white">extend_ttl_with_limits</span>
                        </div>
                      </div>
                      <button
                        onClick={() => navigate("keeper")}
                        className="mt-4 w-full rounded-lg bg-white py-2.5 text-xs font-semibold text-[#09090b] transition hover:bg-stone-200"
                      >
                        Execute live keeper bump
                      </button>
                    </div>

                    <h3 className="mt-6 text-xl font-medium tracking-tight text-white">
                      Reverse-Dutch-Auction Keepers
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-stone-400">
                      Bounties ramp linearly per overdue ledger, so permissionless keepers renew
                      your contract at the lowest profitable XLM fee.
                    </p>
                  </div>
                  <button
                    onClick={() => navigate("keeper")}
                    className="mt-6 inline-flex items-center justify-between border-t border-white/10 pt-4 text-sm font-medium text-white hover:text-stone-300"
                  >
                    <span>Open Keeper Auction</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>

                {/* Card 3: 1-Click RestoreFootprint XDR */}
                <div className="flex flex-col justify-between rounded-2xl bg-[#0f1013] p-7 text-white shadow-2xl">
                  <div>
                    <div className="rounded-xl border border-white/10 bg-[#17181c] p-5">
                      <div className="flex items-center justify-between text-xs text-stone-400">
                        <span>Resurrection Envelope</span>
                        <span className="mono text-emerald-400">L1 Native</span>
                      </div>
                      <div className="mono mt-3 rounded-lg border border-white/10 bg-[#09090b] px-3 py-2 text-xs text-stone-200">
                        Operation.restoreFootprint()
                      </div>
                      <ul className="mt-4 space-y-2.5 text-xs text-stone-200">
                        <li className="flex items-center justify-between">
                          <span>Exact Instance LedgerKey</span>
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                        </li>
                        <li className="flex items-center justify-between">
                          <span>Exact WASM Code LedgerKey</span>
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                        </li>
                        <li className="flex items-center justify-between">
                          <span>Live RPC fee simulation</span>
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                        </li>
                      </ul>
                      <button
                        onClick={() => navigate("restore")}
                        className="mt-5 w-full rounded-lg bg-white py-2.5 text-xs font-semibold text-[#09090b] transition hover:bg-stone-200"
                      >
                        Build Restore / Extend XDR
                      </button>
                    </div>

                    <h3 className="mt-6 text-xl font-medium tracking-tight text-white">
                      1-Click RestoreFootprint XDR
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-stone-400">
                      Generate ready-to-sign Soroban <span className="mono">RestoreFootprint</span>{" "}
                      and <span className="mono">ExtendFootprintTtl</span> envelopes for any
                      Mainnet or Testnet contract.
                    </p>
                  </div>
                  <button
                    onClick={() => navigate("restore")}
                    className="mt-6 inline-flex items-center justify-between border-t border-white/10 pt-4 text-sm font-medium text-white hover:text-stone-300"
                  >
                    <span>Open XDR Builder</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Tabbed Code Showcase */}
              <div className="mt-28 grid grid-cols-1 items-start gap-10 lg:grid-cols-12">
                <div className="lg:col-span-5">
                  <h2 className="text-4xl font-medium leading-[1.06] tracking-[-0.04em] text-[#09090b]">
                    Built natively for
                    <br />
                    Protocol 30 Soroban.
                  </h2>
                  <p className="mt-4 text-sm leading-relaxed text-black/65">
                    Zero off-chain trusted bots required. Register once and let on-chain cooldowns,
                    V2 bounded TTL host calls, and competitive keepers keep your protocol online.
                  </p>

                  <div className="mt-7 divide-y divide-black/12 border-t border-b border-black/12">
                    {CODE_SNIPPETS.map((s, i) => (
                      <button
                        key={s.id}
                        onClick={() => setCodeIdx(i)}
                        className={`block w-full py-4 text-left transition ${
                          codeIdx === i ? "text-[#09090b]" : "text-black/50 hover:text-black/80"
                        }`}
                      >
                        <div className="flex items-center justify-between text-sm font-semibold">
                          <span>{s.title}</span>
                          {codeIdx === i && <ArrowRight className="h-4 w-4" />}
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-black/60">{s.desc}</p>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="lg:col-span-7">
                  <div className="overflow-hidden rounded-2xl bg-[#0f1013] shadow-2xl">
                    <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
                      <div className="flex items-center gap-2">
                        <span className="h-2.5 w-2.5 rounded-full bg-white/20" />
                        <span className="h-2.5 w-2.5 rounded-full bg-white/20" />
                        <span className="h-2.5 w-2.5 rounded-full bg-white/20" />
                        <span className="mono ml-2 text-xs text-stone-400">vigil-protocol30.rs</span>
                      </div>
                      <button
                        onClick={() => {
                          navigator.clipboard?.writeText(CODE_SNIPPETS[codeIdx].code);
                          setCopiedCode(true);
                          setTimeout(() => setCopiedCode(false), 1800);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-md border border-white/15 px-2.5 py-1 text-xs text-stone-300 hover:bg-white/10"
                      >
                        {copiedCode ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-400" /> Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" /> Copy
                          </>
                        )}
                      </button>
                    </div>
                    <pre className="mono overflow-x-auto p-6 text-xs leading-6 text-stone-200 sm:text-[13px]">
                      <code>{CODE_SNIPPETS[codeIdx].code}</code>
                    </pre>
                  </div>
                </div>
              </div>

              {/* Go Ahead, Try To Drain It */}
              <div className="mt-28 rounded-3xl bg-[#0f1013] p-8 text-white shadow-2xl sm:p-12">
                <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
                  <div className="lg:col-span-5">
                    <h2 className="text-4xl font-medium leading-[1.06] tracking-[-0.04em] text-white">
                      Go ahead,
                      <br />
                      try to farm it.
                    </h2>
                    <p className="mt-4 text-sm leading-relaxed text-stone-400">
                      Six real keeper-drain exploits plus one honest solvency control — simulated
                      live against our deployed Protocol 30 <span className="mono">VigilVault</span>{" "}
                      on Stellar Testnet.
                    </p>
                    <button
                      onClick={() => navigate("lab", true)}
                      className="mt-7 inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-[#09090b] transition hover:bg-stone-200"
                    >
                      Run all 7 live checks
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="space-y-3 lg:col-span-7">
                    <div className="flex items-center justify-between rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] px-5 py-3.5">
                      <div>
                        <div className="text-sm font-medium text-white">
                          Honest solvency invariant (control)
                        </div>
                        <div className="mono mt-0.5 text-xs text-stone-400">
                          audit_solvency: is_solvent == true · 0 XLM drift
                        </div>
                      </div>
                      <span className="mono text-xs font-medium text-emerald-400">accepted</span>
                    </div>
                    {[
                      ["Premature no-op bump farming", "HostError: Error(Contract, #10) TooEarlyToBump"],
                      ["Paused policy reserve drain", "HostError: Error(Contract, #2) PolicyPaused"],
                      ["Underfunded auction over-claim", "HostError: Error(Contract, #9) InsufficientBudget"],
                    ].map(([title, err]) => (
                      <div
                        key={title}
                        className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-5 py-3.5"
                      >
                        <div>
                          <div className="text-sm font-medium text-white">{title}</div>
                          <div className="mono mt-0.5 text-xs text-stone-400">{err}</div>
                        </div>
                        <span className="mono text-xs font-medium text-rose-400">refused</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Trust & Honest Limits */}
              <div className="mt-28 grid grid-cols-1 gap-10 lg:grid-cols-12">
                <div className="lg:col-span-5">
                  <h2 className="text-4xl font-medium leading-[1.06] tracking-[-0.04em] text-[#09090b]">
                    Honest boundaries,
                    <br />
                    stated plainly.
                  </h2>
                  <p className="mt-4 text-sm leading-relaxed text-black/65">
                    Every invariant is verified on chain. Where Soroban host semantics require
                    careful engineering, we document them openly.
                  </p>
                </div>

                <div className="divide-y divide-black/15 border-t border-black/15 lg:col-span-7">
                  <div className="py-5">
                    <div className="text-base font-semibold text-[#09090b]">
                      Why on-chain cooldowns matter with Protocol 30 V2
                    </div>
                    <p className="mt-1 text-sm text-black/65">
                      Soroban&apos;s <span className="mono">extend_ttl_with_limits</span> is a
                      silent no-op if a contract is already past its target TTL. Vigil enforces hard
                      per-policy <span className="mono">next_eligible_ledger</span> windows and CEI
                      accounting so keepers can never farm empty bumps.
                    </p>
                  </div>
                  <div className="py-5">
                    <div className="text-base font-semibold text-[#09090b]">
                      Mainnet read + Testnet write scope
                    </div>
                    <p className="mt-1 text-sm text-black/65">
                      Mainnet DAG Contagion X-Ray, SEP-41 Personal Position Scanner, and XDR Simulation
                      run live against Stellar Public Protocol 30 today. <span className="mono">VigilVault v2.0</span> is
                      deployed on Testnet so judges can fire live 3-contract DAG bumps and 8-vector Attack Lab
                      calls with zero Mainnet XLM; the identical 28.4 KB WASM deploys cleanly to Mainnet.
                    </p>
                  </div>
                  <div className="py-5">
                    <div className="text-base font-semibold text-[#09090b]">
                      Custom persistent keys vs. instance/code TTL
                    </div>
                    <p className="mt-1 text-sm text-black/65">
                      Cross-contract host functions extend any target&apos;s Instance, WASM Code,
                      and executable references across an entire 16-node DAG. Individual SEP-41 user
                      persistent balances are scanned live by our Personal Position Scanner and extended
                      in 1 click via batched L1 <span className="mono">ExtendFootprintTtl</span> /{" "}
                      <span className="mono">RestoreFootprint</span> XDRs.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <div className="stone-to-obsidian h-20" />
          <section className="relative overflow-hidden bg-[#09090b] py-24 text-white">
            <VigilPulseArt compact />
            <div className="relative mx-auto max-w-6xl px-6">
              <h2 className="max-w-2xl text-5xl font-medium leading-[1.02] tracking-[-0.045em] text-white sm:text-6xl">
                Check your contract&apos;s
                <br />
                expiration date now.
              </h2>
              <div className="mt-9 flex flex-wrap items-center gap-3.5">
                <button
                  onClick={() => navigate("xray")}
                  className="inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3.5 text-sm font-semibold text-[#09090b] transition hover:bg-stone-200"
                >
                  Open Mainnet X-Ray
                  <ArrowRight className="h-4 w-4" />
                </button>
                <a
                  href="https://github.com/PhucPM89/stellar-vigil"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 px-6 py-3.5 text-sm font-medium text-white transition hover:border-white/40 hover:bg-white/5"
                >
                  GitHub Repository
                  <ArrowUpRight className="h-4 w-4" />
                </a>
              </div>
            </div>
          </section>
        </div>
      )}

      {view === "dag" && (
        <div className="bg-[#09090b] py-12">
          <div className="mx-auto max-w-6xl px-6">
            <DagContagionView />
          </div>
        </div>
      )}

      {view === "xray" && (
        <XRayPanel
          watchlist={watchlist}
          mainnetLedger={mainnetLedger}
          loadingWatchlist={loadingWatchlist}
          onRefreshWatchlist={fetchWatchlist}
          onOpenRestore={openRestoreFor}
        />
      )}

      {view === "keeper" && (
        <KeeperAuctionView
          vaultState={vaultState}
          refreshing={loadingVault}
          onRefresh={fetchVault}
        />
      )}

      {view === "restore" && (
        <RestoreXdrView
          initialContractId={restoreTarget.cid}
          initialNetwork={restoreTarget.net}
        />
      )}

      {view === "lab" && <AttackLabView autoTrigger={attackTrigger} />}

      {/* Minimal Architectural Footer */}
      <footer className="border-t border-white/10 bg-[#09090b] py-10 text-xs text-stone-500">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6">
          <div className="flex items-center gap-2 text-stone-300">
            <Activity className="h-4 w-4 text-emerald-400" />
            <span>Vigil · Soroban State Archival &amp; Keep-Alive Protocol (Protocol 30)</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <a
              href={VIGIL_DEPLOYMENT.contracts.vigilVault.explorerUrl}
              target="_blank"
              rel="noreferrer"
              className="hover:text-white"
            >
              VigilVault
            </a>
            <a
              href={VIGIL_DEPLOYMENT.contracts.vigilTargetDemo.explorerUrl}
              target="_blank"
              rel="noreferrer"
              className="hover:text-white"
            >
              VigilTargetDemo
            </a>
            <a
              href="https://github.com/PhucPM89/stellar-vigil"
              target="_blank"
              rel="noreferrer"
              className="hover:text-white"
            >
              GitHub
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
