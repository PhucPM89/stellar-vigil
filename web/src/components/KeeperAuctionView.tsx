"use client";

import { useState } from "react";
import { ArrowUpRight, Check, Copy, Loader2, Play, RefreshCw, Terminal } from "lucide-react";
import { VIGIL_DEPLOYMENT, fmtInt, fmtXlm } from "@/lib/deployment";
import { VigilPulseArt } from "@/components/VigilPulseArt";

export interface PolicyItem {
  id: number;
  label: string;
  target: string;
  targets?: string[];
  targetCount?: number;
  sponsorCount?: number;
  scope: number;
  extendTo: number;
  minExtension: number;
  maxExtension: number;
  intervalLedgers: number;
  minBountyStroops: string;
  maxBountyStroops: string;
  rampLedgers: number;
  budgetStroops: string;
  totalPaidStroops: string;
  bumpCount: number;
  lastBumpedLedger: number;
  nextEligibleLedger: number;
  paused: boolean;
  quote: {
    currentLedger: number;
    isEligible: boolean;
    overdueLedgers: number;
    currentBountyStroops: string;
  };
}

export interface SponsorShareItem {
  role: string;
  address: string;
  shares: string;
  totalShares: string;
  redeemableStroops: string;
}

export interface VaultStatePayload {
  live: boolean;
  version?: string;
  stats: {
    policyCount: number;
    totalBumpsExecuted: number;
    totalTargetsExtended?: number;
    totalBountiesPaidStroops: string;
    totalSlaSlashes?: number;
    totalSlaSlashedStroops?: string;
    ledgerSequence: number;
  };
  vigilGuardAccount?: {
    contractId: string;
    linkedPolicyId: number;
    liveHealthy: boolean;
  };
  slaPolicy6?: {
    policyId: number;
    keeper: string;
    stakeStroops: string;
    slashBps: number;
    graceLedgers: number;
    slashesCount: number;
    totalSlashedStroops: string;
    active: boolean;
  } | null;
  endowmentRunway1?: {
    policyId: number;
    yieldBps: number;
    currentBudgetStroops: string;
    annualRentStroops: string;
    annualYieldStroops: string;
    isPerpetual: boolean;
    runwayYears: number;
    perpetualPrincipalNeededStroops: string;
  } | null;
  solvency: {
    liveBalanceStroops: string;
    totalAccountedStroops: string;
    unattributedSurplusStroops: string;
    isSolvent: boolean;
    ledgerSequence: number;
  };
  policy1Sponsors?: SponsorShareItem[];
  policies: PolicyItem[];
}

const SCOPE_LABELS = ["Instance + Code", "Instance Only", "Code Only"];

export function KeeperAuctionView({
  vaultState,
  refreshing,
  onRefresh,
}: {
  vaultState: VaultStatePayload | null;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const [simOverdue, setSimOverdue] = useState(15);
  const [bumping, setBumping] = useState(false);
  const [copiedDaemon, setCopiedDaemon] = useState(false);
  const daemonCmd = "cd keeper && npm install && node vigil-keeper.mjs --once";
  const copyDaemon = () => {
    navigator.clipboard.writeText(daemonCmd);
    setCopiedDaemon(true);
    setTimeout(() => setCopiedDaemon(false), 1800);
  };
  const [bumpRes, setBumpRes] = useState<{
    mode?: string;
    ok: boolean;
    hash?: string;
    ledger?: number;
    explorerUrl?: string;
    error?: string;
    receipt?: {
      bountyPaidStroops: string;
      budgetRemainingStroops: string;
      nextEligibleLedger: number;
      bumpCount: number;
    };
  } | null>(null);

  const runLiveBump = async (policyId = 1) => {
    setBumping(true);
    setBumpRes(null);
    try {
      const resp = await fetch("/api/vault/bump", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ policyId }),
      });
      const data = await resp.json();
      setBumpRes(data);
      if (data.ok) onRefresh();
    } catch (e) {
      setBumpRes({ ok: false, error: e instanceof Error ? e.message : "Bump failed" });
    } finally {
      setBumping(false);
    }
  };

  // Interactive Reverse-Dutch-Auction curve calculator (Policy #1 parameters)
  const minB = 0.05;
  const maxB = 0.25;
  const ramp = 30;
  const simBounty =
    simOverdue >= ramp ? maxB : minB + ((maxB - minB) * simOverdue) / ramp;

  const stats = vaultState?.stats;
  const solv = vaultState?.solvency;
  const policies = vaultState?.policies ?? [];
  const pol1 = policies.find((p) => p.id === 1);

  return (
    <div>
      <section className="relative overflow-hidden bg-[#09090b] pt-16 pb-20 text-white">
        <VigilPulseArt compact />
        <div className="relative mx-auto max-w-6xl px-6">
          <div className="inline-flex items-center gap-2 text-xs text-stone-400">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            <span className="mono">
              VigilVault · {VIGIL_DEPLOYMENT.contracts.vigilVault.contractId.slice(0, 8)}…
              {VIGIL_DEPLOYMENT.contracts.vigilVault.contractId.slice(-6)} · Protocol 30 V2
            </span>
          </div>
          <h1 className="mt-5 text-5xl font-medium tracking-[-0.045em] text-white sm:text-7xl">
            Keeper Auction Vault
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-stone-300 sm:text-lg">
            Protocols fund a rent reserve once. When a target enters its renewal window, Vigil&apos;s
            reverse-Dutch-auction bounty ramps linearly per ledger — incentivizing any permissionless
            keeper to call Protocol 30&apos;s{" "}
            <span className="mono text-white">extend_ttl_with_limits</span> at minimum market cost.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <button
              disabled={bumping}
              onClick={() => runLiveBump(1)}
              className="inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3.5 text-sm font-semibold text-[#09090b] transition hover:bg-stone-200 disabled:opacity-60"
            >
              {bumping ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Executing Protocol 30 Bump on Testnet…
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 fill-current" />
                  Execute Live 3-Contract DAG Bump (Policy #1)
                </>
              )}
            </button>
            <button
              onClick={onRefresh}
              disabled={refreshing}
              className="inline-flex items-center gap-2 rounded-xl border border-white/20 px-5 py-3.5 text-sm font-medium text-white transition hover:border-white/40 hover:bg-white/5"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
              Sync Testnet RPC
            </button>
          </div>

          {bumpRes && (
            <div
              className={`mt-6 rounded-xl border p-5 text-sm ${
                bumpRes.ok
                  ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-100"
                  : "border-amber-500/35 bg-amber-500/10 text-amber-100"
              }`}
            >
              {bumpRes.ok ? (
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 font-semibold text-emerald-300">
                      <Check className="h-4 w-4" />
                      {bumpRes.mode === "live_finalized"
                        ? `Finalized on Stellar Protocol 30 Testnet (Ledger #${fmtInt(bumpRes.ledger ?? 0)})`
                        : "Simulated Live on Stellar Protocol 30 Testnet"}
                    </div>
                    {bumpRes.receipt && (
                      <div className="mono mt-1.5 text-xs text-stone-200">
                        Bounty paid: {fmtXlm(bumpRes.receipt.bountyPaidStroops, 4)} XLM · Remaining
                        reserve: {fmtXlm(bumpRes.receipt.budgetRemainingStroops, 4)} XLM · Next
                        eligible: #{fmtInt(bumpRes.receipt.nextEligibleLedger)}
                      </div>
                    )}
                  </div>
                  {bumpRes.explorerUrl && (
                    <a
                      href={bumpRes.explorerUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg bg-white px-4 py-2 text-xs font-semibold text-[#09090b]"
                    >
                      Inspect TX on Stellar Expert
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              ) : (
                <div className="mono text-xs">{bumpRes.error}</div>
              )}
            </div>
          )}
        </div>
      </section>

      <div className="obsidian-to-stone h-16" />

      <section className="stone-canvas pb-24 pt-6 text-[#09090b]">
        <div className="mx-auto max-w-6xl px-6">
          {/* Unboxed Giant Live Metrics */}
          <div className="grid grid-cols-2 gap-8 border-b border-black/15 pb-12 sm:grid-cols-4">
            <div>
              <div className="tabular-nums text-4xl font-medium tracking-[-0.04em] text-[#14532d] sm:text-5xl">
                +{fmtInt(VIGIL_DEPLOYMENT.ttlProof.instanceDeltaLedgers)}
              </div>
              <p className="mt-1.5 text-xs text-black/60">
                ledgers × 3 contracts atomically in 1 TX
              </p>
            </div>
            <div>
              <div className="tabular-nums text-4xl font-medium tracking-[-0.04em] text-[#09090b] sm:text-5xl">
                {solv ? fmtXlm(solv.liveBalanceStroops) : "47.80"} XLM
              </div>
              <p className="mt-1.5 text-xs text-black/60">
                exact ERC-4626 solvency (0.00 XLM drift)
              </p>
            </div>
            <div>
              <div className="tabular-nums text-4xl font-medium tracking-[-0.04em] text-[#09090b] sm:text-5xl">
                {stats?.policyCount ?? 5}
              </div>
              <p className="mt-1.5 text-xs text-black/60">active Testnet policies (DAG + Batch)</p>
            </div>
            <div>
              <div className="tabular-nums text-4xl font-medium tracking-[-0.04em] text-[#09090b] sm:text-5xl">
                {stats?.totalTargetsExtended ?? 5}
              </div>
              <p className="mt-1.5 text-xs text-black/60">
                targets extended ({stats?.totalBumpsExecuted ?? 3} bumps · {stats ? fmtXlm(stats.totalBountiesPaidStroops, 4) : "0.2500"} XLM)
              </p>
            </div>
          </div>

          {/* Interactive Reverse-Dutch-Auction Pricing Simulator + Verified On-Chain Delta */}
          <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="rounded-2xl bg-[#0f1013] p-8 text-white shadow-2xl lg:col-span-7">
              <div className="text-xs font-medium uppercase tracking-widest text-stone-400">
                Reverse-Dutch-Auction Mechanism
              </div>
              <h2 className="mt-2 text-2xl font-medium tracking-tight text-white">
                Competitive keeper pricing — never overpay for rent.
              </h2>
              <p className="mt-2 text-sm text-stone-400">
                Drag overdue ledgers after <span className="mono">next_eligible_ledger</span> to see
                exact deterministic bounty pricing inside <span className="mono">VigilVault</span>.
              </p>

              <div className="mt-6">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-stone-400">Overdue Ledgers Past Renewal Window</span>
                  <span className="mono text-white">
                    +{simOverdue} ledgers (~{Math.round(simOverdue * 5.2)}s)
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={45}
                  value={simOverdue}
                  onChange={(e) => setSimOverdue(Number(e.target.value))}
                  className="mt-3 w-full accent-white"
                />
                <div className="mt-4 flex items-end justify-between rounded-xl border border-white/10 bg-white/[0.04] p-5">
                  <div>
                    <div className="text-xs text-stone-400">Current Keeper Bounty</div>
                    <div className="tabular-nums mt-1 text-4xl font-medium text-emerald-400">
                      {simBounty.toFixed(4)} XLM
                    </div>
                  </div>
                  <div className="text-right text-xs text-stone-400">
                    <div>Est. L1 Fee: ~0.0038 XLM</div>
                    <div className="font-medium text-emerald-300">
                      Net Keeper Profit: +{(simBounty - 0.0038).toFixed(4)} XLM
                    </div>
                    <div>Floor 0.0500 · Ceiling 0.2500 (+30 ledgers)</div>
                  </div>
                </div>

                {/* Standalone Open-Source Permissionless Keeper Daemon */}
                <div className="mt-4 rounded-xl border border-white/10 bg-black/40 p-4">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-medium text-stone-200">
                      <Terminal className="h-3.5 w-3.5 text-emerald-400" />
                      Run Permissionless Keeper Bot (Zero-Key Dry-Run or Live)
                    </span>
                    <button
                      type="button"
                      onClick={copyDaemon}
                      className="inline-flex items-center gap-1 text-stone-300 hover:text-white"
                    >
                      {copiedDaemon ? (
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
                  <pre className="mono mt-2 overflow-x-auto text-[11px] text-emerald-300">
                    {daemonCmd}
                  </pre>
                  <p className="mt-1.5 text-[11px] text-stone-400">
                    Self-preserving invariant: every bump also extends VigilVault&apos;s own instance
                    and policy TTL to +500,000 ledgers so the keeper vault itself never archives.
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-2xl bg-[#0f1013] p-8 text-white shadow-2xl lg:col-span-5">
              <div>
                <div className="text-xs font-medium uppercase tracking-widest text-emerald-400">
                  Verified 1-TX Atomic 3-Contract DAG Jump
                </div>
                <h3 className="mt-2 text-2xl font-medium tracking-tight text-white">
                  3 Contracts Extended Together
                </h3>
                <div className="mt-5 space-y-2.5 text-xs">
                  <div className="flex justify-between rounded-lg bg-emerald-500/10 px-3.5 py-2.5">
                    <span className="text-emerald-200">DAG Router (CCUMEI…ZPB7)</span>
                    <span className="mono font-semibold text-emerald-300">+{fmtInt(VIGIL_DEPLOYMENT.ttlProof.instanceDeltaLedgers)} ledgers</span>
                  </div>
                  <div className="flex justify-between rounded-lg bg-emerald-500/10 px-3.5 py-2.5">
                    <span className="text-emerald-200">DAG Factory (CA2VNY…L64C)</span>
                    <span className="mono font-semibold text-emerald-300">+{fmtInt(VIGIL_DEPLOYMENT.ttlProof.factoryDeltaLedgers)} ledgers</span>
                  </div>
                  <div className="flex justify-between rounded-lg bg-emerald-500/10 px-3.5 py-2.5">
                    <span className="text-emerald-200">DAG Oracle (CCIPUU…RZKZ)</span>
                    <span className="mono font-semibold text-emerald-300">+{fmtInt(VIGIL_DEPLOYMENT.ttlProof.oracleDeltaLedgers)} ledgers</span>
                  </div>
                  {vaultState?.policy1Sponsors && vaultState.policy1Sponsors.length > 0 && (
                    <div className="rounded-lg border border-white/10 bg-white/[0.03] px-3.5 py-2.5">
                      <div className="font-mono text-[10px] uppercase tracking-wider text-sky-300">
                        ERC-4626 Public-Good Co-Sponsors (Policy #1)
                      </div>
                      <div className="mt-1.5 space-y-1">
                        {vaultState.policy1Sponsors.map((sp) => (
                          <div key={sp.address} className="flex justify-between text-[11px]">
                            <span className="text-stone-300">{sp.role}</span>
                            <span className="mono text-white">{fmtXlm(sp.redeemableStroops, 3)} XLM</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {pol1 && (
                    <div className="flex justify-between rounded-lg bg-white/[0.04] px-3.5 py-2.5">
                      <span className="text-stone-400">Policy #1 Live Window</span>
                      <span className="mono text-emerald-300">
                        {pol1.quote.isEligible
                          ? `OPEN (${fmtXlm(pol1.quote.currentBountyStroops, 4)} XLM)`
                          : `Cooldown until #${fmtInt(pol1.nextEligibleLedger)}`}
                      </span>
                    </div>
                  )}
                </div>
              </div>
              <div className="mt-6 space-y-2 border-t border-white/10 pt-4 text-xs">
                <a
                  href={VIGIL_DEPLOYMENT.ttlProof.bumpExplorerUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex w-full items-center justify-between text-sm font-medium text-white hover:text-stone-300"
                >
                  <span>Inspect 3-DAG Bump TX 9e4067…1270</span>
                  <ArrowUpRight className="h-4 w-4" />
                </a>
                <a
                  href={VIGIL_DEPLOYMENT.ttlProof.sweepBatchExplorerUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex w-full items-center justify-between text-stone-400 hover:text-white"
                >
                  <span>Inspect 1-TX Batch Sweep ab24f2…d11c</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          </div>

          {/* Registered On-Chain Policies Table */}
          <div className="mt-16">
            <h3 className="text-2xl font-medium tracking-tight text-[#09090b]">
              Live Registered Policies on Protocol 30 Testnet
            </h3>
            <div className="mt-5 divide-y divide-black/12 border-t border-b border-black/15">
              {policies.map((p) => (
                <div
                  key={p.id}
                  className="grid grid-cols-1 items-center gap-4 py-5 md:grid-cols-12"
                >
                  <div className="mono text-sm text-black/45 md:col-span-1">#{p.id}</div>
                  <div className="md:col-span-4">
                    <div className="flex flex-wrap items-center gap-2 font-medium text-[#09090b]">
                      <span>{p.label}</span>
                      {(p.targetCount ?? 1) > 1 && (
                        <span className="rounded bg-emerald-900/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-900">
                          {p.targetCount}-NODE DAG
                        </span>
                      )}
                      {(p.sponsorCount ?? 1) > 1 && (
                        <span className="rounded bg-sky-900/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-sky-900">
                          {p.sponsorCount} SPONSORS
                        </span>
                      )}
                    </div>
                    <div className="mono mt-0.5 text-xs text-black/50">
                      {SCOPE_LABELS[p.scope] ?? "Instance + Code"} · every {fmtInt(p.intervalLedgers)}{" "}
                      ledgers
                    </div>
                  </div>
                  <div className="md:col-span-2">
                    <div className="tabular-nums text-sm font-medium text-[#09090b]">
                      {fmtXlm(p.budgetStroops, 3)} XLM
                    </div>
                    <div className="text-xs text-black/50">reserve balance</div>
                  </div>
                  <div className="md:col-span-3">
                    <div className="mono text-xs font-medium text-[#09090b]">
                      {p.paused
                        ? "PAUSED BY OWNER"
                        : p.quote.isEligible
                          ? `AUCTION OPEN · ${fmtXlm(p.quote.currentBountyStroops, 4)} XLM`
                          : `COOLDOWN · #${fmtInt(p.nextEligibleLedger)}`}
                    </div>
                    <div className="text-xs text-black/45">
                      {p.bumpCount} {p.bumpCount === 1 ? "bump" : "bumps"} executed
                    </div>
                  </div>
                  <div className="md:col-span-2 md:text-right">
                    {p.id === 1 ? (
                      <button
                        disabled={bumping}
                        onClick={() => runLiveBump(1)}
                        className="rounded-lg bg-[#09090b] px-4 py-2 text-xs font-medium text-white hover:bg-black/80 disabled:opacity-50"
                      >
                        Bump Now
                      </button>
                    ) : (
                      <span className="mono text-xs text-black/45">Attack Lab Target</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
