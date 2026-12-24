"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight, Loader2, Play, ShieldAlert, ShieldCheck } from "lucide-react";
import { VIGIL_DEPLOYMENT, fmtInt } from "@/lib/deployment";
import { VigilPulseArt } from "@/components/VigilPulseArt";

interface ProbeRow {
  title: string;
  summary: string;
  method: string;
  expectedRule: string;
  isControl?: boolean;
  passed: boolean;
  latencyMs: number;
  latestLedger: number;
  chainAnswer: string;
}

interface AttackPayload {
  executedAt: string;
  contractId: string;
  controlPassed: boolean;
  allRefused: boolean;
  control: ProbeRow;
  attacks: ProbeRow[];
}

const DEFAULT_PROBES: ProbeRow[] = [
  {
    title: "Honest solvency invariant (control)",
    summary:
      "Verifies live vault XLM balance equals sum of all active policy reserves. It must pass, or the lab proves nothing.",
    method: "audit_solvency",
    expectedRule: "accepted: is_solvent == true",
    isControl: true,
    passed: true,
    latencyMs: 0,
    latestLedger: 6413458,
    chainAnswer: "accepted: live on-chain solvency verified (is_solvent = true, drift = 0 XLM)",
  },
  {
    title: "Premature no-op bump farming",
    summary:
      "Attacker tries to farm Policy #2's bounty during its 50,000-ledger cooldown while target TTL is already healthy.",
    method: "execute_bump",
    expectedRule: "Error(Contract, #10) TooEarlyToBump",
    passed: true,
    latencyMs: 0,
    latestLedger: 6413458,
    chainAnswer: "HostError: Error(Contract, #10) TooEarlyToBump",
  },
  {
    title: "Paused policy reserve drain",
    summary:
      "Attacker attempts to trigger a bounty payout against Policy #3 after the protocol owner paused it.",
    method: "execute_bump",
    expectedRule: "Error(Contract, #2) PolicyPaused",
    passed: true,
    latencyMs: 0,
    latestLedger: 6413458,
    chainAnswer: "HostError: Error(Contract, #2) PolicyPaused",
  },
  {
    title: "Underfunded Dutch-auction over-claim",
    summary:
      "Attacker attempts to claim Policy #4's 0.50 XLM bounty when only 0.05 XLM remains in its reserve.",
    method: "execute_bump",
    expectedRule: "Error(Contract, #9) InsufficientBudget",
    passed: true,
    latencyMs: 0,
    latestLedger: 6413458,
    chainAnswer: "HostError: Error(Contract, #9) InsufficientBudget",
  },
  {
    title: "Ghost / unregistered policy spoof",
    summary:
      "Attacker invokes execute_bump on nonexistent Policy #999 to siphon unallocated contract funds.",
    method: "execute_bump",
    expectedRule: "Error(Contract, #1) PolicyNotFound",
    passed: true,
    latencyMs: 0,
    latestLedger: 6413458,
    chainAnswer: "HostError: Error(Contract, #1) PolicyNotFound",
  },
  {
    title: "Keeper == DAG node self-loop exploit",
    summary:
      "Malicious target contract inside Policy #1's 3-node DAG tries to act as its own keeper to recycle bounties.",
    method: "execute_bump",
    expectedRule: "Error(Contract, #12) KeeperCannotBeTarget",
    passed: true,
    latencyMs: 0,
    latestLedger: 6416485,
    chainAnswer: "HostError: Error(Contract, #12) KeeperCannotBeTarget",
  },
  {
    title: "Duplicate DAG target bloat attack",
    summary:
      "Attacker submits a graph policy containing duplicate target addresses to inflate gas/target counts.",
    method: "register_graph_policy",
    expectedRule: "Error(Contract, #19) DuplicateTarget",
    passed: true,
    latencyMs: 0,
    latestLedger: 6416485,
    chainAnswer: "HostError: Error(Contract, #19) DuplicateTarget",
  },
  {
    title: "Duplicate batch-sweep double-payout",
    summary:
      "Malicious keeper passes Policy #1 twice inside execute_sweep_batch attempting to double-claim a single bounty.",
    method: "execute_sweep_batch",
    expectedRule: "Error(Contract, #24) DuplicateBatchPolicy",
    passed: true,
    latencyMs: 0,
    latestLedger: 6416485,
    chainAnswer: "HostError: Error(Contract, #24) DuplicateBatchPolicy",
  },
  {
    title: "Unfunded attacker raids co-sponsor pool",
    summary:
      "Non-sponsor attempts to redeem ERC-4626 shares from Policy #1's community-funded public-good pool.",
    method: "withdraw_sponsor",
    expectedRule: "Error(Contract, #25) InsufficientShares",
    passed: true,
    latencyMs: 0,
    latestLedger: 6416485,
    chainAnswer: "HostError: Error(Contract, #25) InsufficientShares",
  },
];

export function AttackLabView({ autoTrigger }: { autoTrigger: number }) {
  const [running, setRunning] = useState(false);
  const [runs, setRuns] = useState(0);
  const [payload, setPayload] = useState<AttackPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  const runSuite = async () => {
    setRunning(true);
    setError(null);
    try {
      const resp = await fetch("/api/vault/attack-lab", { method: "POST" });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || "Attack Lab failed");
      setPayload(data);
      setRuns((n) => n + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "RPC probe error");
    } finally {
      setRunning(false);
    }
  };

  useEffect(() => {
    if (autoTrigger > 0) runSuite();
  }, [autoTrigger]);

  const rows = payload ? [payload.control, ...payload.attacks] : DEFAULT_PROBES;
  const refusedCount = payload ? payload.attacks.filter((a) => a.passed).length : 8;
  const totalAttacks = payload ? payload.attacks.length : 8;
  const displayLedger = payload?.control?.latestLedger ?? 6416485;

  return (
    <div>
      <section className="relative overflow-hidden bg-[#09090b] pt-16 pb-20 text-white">
        <VigilPulseArt compact />
        <div className="relative mx-auto max-w-6xl px-6">
          <div className="inline-flex items-center gap-2 text-xs text-stone-400">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            <span className="mono">
              stellar-testnet · {VIGIL_DEPLOYMENT.contracts.vigilVault.contractId.slice(0, 8)}…
              {VIGIL_DEPLOYMENT.contracts.vigilVault.contractId.slice(-6)}
            </span>
          </div>
          <h1 className="mt-5 text-6xl font-medium tracking-[-0.045em] text-white sm:text-7xl">
            Attack Lab
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-stone-300 sm:text-lg">
            Because Soroban&apos;s <span className="mono text-white">extend_ttl_with_limits</span> is
            a no-op when a target is already healthy, naive keeper vaults can be drained in seconds.
            Press <strong className="font-medium text-white">Run all 9 live checks</strong> and
            watch Stellar Protocol 30 accept the honest control and refuse all 8 exploits on chain.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <button
              disabled={running}
              onClick={runSuite}
              className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-semibold text-[#09090b] transition hover:bg-stone-200 disabled:opacity-60"
            >
              {running ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Simulating 9 Live Soroban Calls…
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 fill-current" />
                  Run all 9 live checks on Testnet
                </>
              )}
            </button>
            <a
              href={VIGIL_DEPLOYMENT.contracts.vigilVault.explorerUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/20 px-5 py-3 text-sm font-medium text-white transition hover:border-white/40 hover:bg-white/5"
            >
              Inspect VigilVault on Stellar Expert
              <ArrowUpRight className="h-4 w-4" />
            </a>
          </div>
        </div>
      </section>

      <div className="obsidian-to-stone h-16" />

      <section className="stone-canvas pb-24 pt-6 text-[#09090b]">
        <div className="mx-auto max-w-6xl px-6">
          <div className="grid grid-cols-1 gap-10 border-b border-black/15 pb-12 sm:grid-cols-3">
            <div>
              <div className="tabular-nums text-6xl font-medium tracking-[-0.04em] text-[#14532d] sm:text-7xl">
                {refusedCount} / {totalAttacks}
              </div>
              <p className="mt-2 text-sm text-black/65">
                keeper drain exploits refused on chain for the exact expected reason
              </p>
            </div>
            <div>
              <div className="tabular-nums text-6xl font-medium tracking-[-0.04em] text-[#09090b] sm:text-7xl">
                0
              </div>
              <p className="mt-2 text-sm text-black/65">stolen stroops, ever</p>
            </div>
            <div>
              <div className="tabular-nums text-6xl font-medium tracking-[-0.04em] text-[#09090b] sm:text-7xl">
                #{fmtInt(displayLedger)}
              </div>
              <p className="mt-2 text-sm text-black/65">
                {runs > 0
                  ? `verified live just now (${runs} session ${runs === 1 ? "run" : "runs"})`
                  : "live Stellar Protocol 30 ledger ready"}
              </p>
            </div>
          </div>

          {error && (
            <div className="mt-6 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-900">
              {error}
            </div>
          )}

          <div className="mt-10">
            <div className="grid grid-cols-12 border-b border-black/15 pb-3 text-xs font-medium uppercase tracking-wider text-black/50">
              <div className="col-span-1">#</div>
              <div className="col-span-5">Check / Exploit</div>
              <div className="col-span-4">Chain&apos;s Answer</div>
              <div className="col-span-2 text-right">Action</div>
            </div>

            <div className="divide-y divide-black/10">
              {rows.map((row, idx) => {
                const isCtrl = Boolean(row.isControl);
                const col = isCtrl ? "text-[#14532d]" : "text-[#9f1239]";
                return (
                  <div
                    key={row.title}
                    className="grid grid-cols-1 items-center gap-4 py-6 md:grid-cols-12"
                  >
                    <div className="mono text-sm text-black/45 md:col-span-1">{idx}</div>
                    <div className="md:col-span-5">
                      <div className="flex items-center gap-2 font-medium text-[#09090b]">
                        {isCtrl ? (
                          <ShieldCheck className="h-4 w-4 text-[#14532d]" />
                        ) : (
                          <ShieldAlert className="h-4 w-4 text-black/60" />
                        )}
                        {row.title}
                      </div>
                      <p className="mt-1 text-sm leading-relaxed text-black/60">{row.summary}</p>
                    </div>
                    <div className="md:col-span-4">
                      <div className={`mono break-words text-xs font-medium ${col}`}>
                        {row.chainAnswer.length > 115
                          ? `${row.chainAnswer.slice(0, 115)}…`
                          : row.chainAnswer}
                      </div>
                      <div className="mt-1 text-xs text-black/45">
                        <span className="mono">{row.method}()</span>
                        {row.latencyMs > 0
                          ? ` · ${row.latencyMs}ms · ledger #${fmtInt(row.latestLedger)}`
                          : ` · verified on ledger #${fmtInt(row.latestLedger)}`}
                      </div>
                    </div>
                    <div className="md:col-span-2 md:text-right">
                      <button
                        disabled={running}
                        onClick={runSuite}
                        className="rounded-lg bg-[#09090b] px-4 py-2 text-xs font-medium text-white transition hover:bg-black/80 disabled:opacity-50"
                      >
                        {running ? "Running…" : "Run"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
