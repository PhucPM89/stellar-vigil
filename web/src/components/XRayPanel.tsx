"use client";

import { useState } from "react";
import { ArrowRight, ArrowUpRight, Check, Copy, Loader2, RefreshCw, Search } from "lucide-react";
import { VIGIL_DEPLOYMENT, fmtInt } from "@/lib/deployment";
import type { ContractXRay, StellarNet } from "@/lib/stellar";
import { VigilPulseArt } from "@/components/VigilPulseArt";

const STATUS_STYLE: Record<ContractXRay["status"], { dot: string; text: string; bg: string }> = {
  ALIVE: { dot: "bg-emerald-500", text: "text-[#14532d]", bg: "bg-emerald-500/12" },
  EXPIRING: { dot: "bg-amber-500", text: "text-[#92400e]", bg: "bg-amber-500/15" },
  CRITICAL: { dot: "bg-rose-500", text: "text-[#9f1239]", bg: "bg-rose-500/15" },
  ARCHIVED: { dot: "bg-rose-600", text: "text-[#9f1239]", bg: "bg-rose-500/20" },
};

export function XRayPanel({
  watchlist,
  mainnetLedger,
  loadingWatchlist,
  onRefreshWatchlist,
  onOpenRestore,
}: {
  watchlist: ContractXRay[];
  mainnetLedger: number;
  loadingWatchlist: boolean;
  onRefreshWatchlist: () => void;
  onOpenRestore: (contractId: string, network: StellarNet) => void;
}) {
  const [network, setNetwork] = useState<StellarNet>("mainnet");
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [customResult, setCustomResult] = useState<ContractXRay | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedBadge, setCopiedBadge] = useState(false);

  const copyBadgeMd = (cid: string, net: StellarNet) => {
    const badgeUrl = `https://stellar-vigil.vercel.app/api/badge/${cid}?network=${net}`;
    const md = `[![Soroban TTL](${badgeUrl})](https://stellar-vigil.vercel.app)`;
    navigator.clipboard.writeText(md);
    setCopiedBadge(true);
    setTimeout(() => setCopiedBadge(false), 1800);
  };

  const inspectAddress = async (cid: string, net: StellarNet) => {
    const clean = cid.trim();
    if (!clean) return;
    setSearching(true);
    setError(null);
    try {
      const resp = await fetch(
        `/api/xray?network=${net}&contractId=${encodeURIComponent(clean)}`,
        { cache: "no-store" }
      );
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || "Inspection failed");
      setCustomResult(data.item);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to inspect contract");
    } finally {
      setSearching(false);
    }
  };

  return (
    <div>
      {/* Obsidian Editorial Header */}
      <section className="relative overflow-hidden bg-[#09090b] pt-16 pb-20 text-white">
        <VigilPulseArt compact />
        <div className="relative mx-auto max-w-6xl px-6">
          <div className="inline-flex items-center gap-2 text-xs text-stone-400">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            <span className="mono">
              stellar-mainnet · Protocol 30 · ledger #{fmtInt(mainnetLedger)}
            </span>
          </div>
          <h1 className="mt-5 text-5xl font-medium tracking-[-0.045em] text-white sm:text-7xl">
            Mainnet State X-Ray
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-stone-300 sm:text-lg">
            Paste any Stellar Mainnet or Testnet Soroban contract ID (<span className="mono">C...</span>).
            Vigil queries <span className="mono text-white">getLedgerEntries</span> live to separate{" "}
            <strong className="font-medium text-white">Instance TTL</strong> from{" "}
            <strong className="font-medium text-white">WASM Code TTL</strong> — because a contract
            breaks if either archives.
          </p>

          {/* Live Contract Lookup Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              inspectAddress(query, network);
            }}
            className="mt-8 flex flex-col gap-3 sm:flex-row"
          >
            <div className="flex rounded-xl border border-white/15 bg-white/[0.04] p-1">
              {(["mainnet", "testnet"] as StellarNet[]).map((net) => (
                <button
                  type="button"
                  key={net}
                  onClick={() => setNetwork(net)}
                  className={`rounded-lg px-4 py-2 text-xs font-medium capitalize transition ${
                    network === net
                      ? "bg-white text-[#09090b]"
                      : "text-stone-400 hover:text-white"
                  }`}
                >
                  {net}
                </button>
              ))}
            </div>
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-500" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Paste any Stellar C... contract ID (e.g. CAG5LRYQ...)"
                className="mono w-full rounded-xl border border-white/15 bg-white/[0.04] py-3 pl-11 pr-4 text-xs text-white placeholder:text-stone-500 focus:border-white/40 focus:outline-none sm:text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={searching}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-6 py-3 text-sm font-semibold text-[#09090b] transition hover:bg-stone-200 disabled:opacity-60"
            >
              {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : "Inspect TTL"}
            </button>
          </form>

          {/* Quick Presets */}
          <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-stone-400">
            <span>Quick inspect:</span>
            {VIGIL_DEPLOYMENT.mainnetWatchlist.slice(0, 4).map((w) => (
              <button
                key={w.contractId}
                type="button"
                onClick={() => {
                  setNetwork("mainnet");
                  setQuery(w.contractId);
                  inspectAddress(w.contractId, "mainnet");
                }}
                className="rounded-full border border-white/12 px-3 py-1 text-stone-300 transition hover:border-white/35 hover:text-white"
              >
                {w.name}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setNetwork("testnet");
                setQuery(VIGIL_DEPLOYMENT.contracts.vigilTargetDemo.contractId);
                inspectAddress(VIGIL_DEPLOYMENT.contracts.vigilTargetDemo.contractId, "testnet");
              }}
              className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-emerald-300 transition hover:bg-emerald-500/20"
            >
              VigilTargetDemo (Testnet)
            </button>
          </div>

          {error && (
            <div className="mt-5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
              {error}
            </div>
          )}

          {/* Custom Inspection Result Card */}
          {customResult && (
            <div className="mt-8 rounded-2xl border border-white/15 bg-[#121215] p-6 shadow-2xl">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-5">
                <div>
                  <div className="flex items-center gap-2.5">
                    <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-medium uppercase tracking-wider text-stone-300">
                      {customResult.network}
                    </span>
                    <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                      {customResult.status}
                    </span>
                    <span className="mono text-xs text-stone-400">
                      {customResult.executableType}
                      {customResult.wasmSizeBytes
                        ? ` · ${(customResult.wasmSizeBytes / 1024).toFixed(1)} KB`
                        : ""}
                    </span>
                  </div>
                  <div className="mono mt-2 break-all text-sm text-white">
                    {customResult.contractId}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => onOpenRestore(customResult.contractId, customResult.network)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-white px-4 py-2 text-xs font-semibold text-[#09090b] transition hover:bg-stone-200"
                  >
                    Build Extend / Restore XDR
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <a
                    href={customResult.explorerUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-3.5 py-2 text-xs text-stone-300 hover:border-white/35 hover:text-white"
                  >
                    Stellar Expert
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-6 sm:grid-cols-4">
                <div>
                  <div className="text-xs text-stone-400">Instance TTL Remaining</div>
                  <div className="tabular-nums mt-1 text-2xl font-medium text-white">
                    {customResult.instanceDaysLeft}d
                  </div>
                  <div className="mono text-[11px] text-stone-500">
                    until #{fmtInt(customResult.instanceLiveUntil ?? 0)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-stone-400">WASM Code TTL</div>
                  <div className="tabular-nums mt-1 text-2xl font-medium text-white">
                    {customResult.codeDaysLeft !== null ? `${customResult.codeDaysLeft}d` : "Native SAC"}
                  </div>
                  <div className="mono text-[11px] text-stone-500">
                    {customResult.codeLiveUntil
                      ? `until #${fmtInt(customResult.codeLiveUntil)}`
                      : "Built-in Stellar Asset"}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-stone-400">Estimated Archival Date</div>
                  <div className="tabular-nums mt-1 text-2xl font-medium text-white">
                    {customResult.estimatedArchivalDate ?? "Archived"}
                  </div>
                  <div className="mono text-[11px] text-stone-500">
                    {fmtInt(customResult.effectiveLedgersLeft)} ledgers left
                  </div>
                </div>
                <div>
                  <div className="text-xs text-stone-400">Instance Storage Keys</div>
                  <div className="tabular-nums mt-1 text-2xl font-medium text-white">
                    {customResult.instanceStorageKeys}
                  </div>
                  <div className="mono text-[11px] text-stone-500">
                    ledger #{fmtInt(customResult.latestLedger)}
                  </div>
                </div>
              </div>

              {/* Live Embeddable GitHub README SVG Badge */}
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-xs text-stone-400">Live README Badge:</span>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`/api/badge/${customResult.contractId}?network=${customResult.network}`}
                    alt="Live Soroban TTL Badge"
                    className="h-[22px] w-auto"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => copyBadgeMd(customResult.contractId, customResult.network)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-stone-200 transition hover:border-white/35 hover:text-white"
                >
                  {copiedBadge ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      Copied Markdown
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy README Markdown
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      <div className="obsidian-to-stone h-16" />

      {/* Warm Stone Editorial Mainnet Watchlist Ledger */}
      <section className="stone-canvas pb-24 pt-6 text-[#09090b]">
        <div className="mx-auto max-w-6xl px-6">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-black/15 pb-8">
            <div>
              <div className="text-xs font-medium uppercase tracking-widest text-black/50">
                Live Stellar Mainnet Watchlist
              </div>
              <h2 className="mt-2 text-4xl font-medium tracking-[-0.04em] text-[#09090b]">
                Production contracts ticking on Mainnet right now.
              </h2>
            </div>
            <button
              onClick={onRefreshWatchlist}
              disabled={loadingWatchlist}
              className="inline-flex items-center gap-2 rounded-lg bg-[#09090b] px-4 py-2.5 text-xs font-medium text-white transition hover:bg-black/80 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingWatchlist ? "animate-spin" : ""}`} />
              Refresh Mainnet RPC
            </button>
          </div>

          <div className="mt-8">
            <div className="hidden grid-cols-12 border-b border-black/15 pb-3 text-xs font-medium uppercase tracking-wider text-black/50 md:grid">
              <div className="col-span-3">Protocol / Contract</div>
              <div className="col-span-2">Instance TTL</div>
              <div className="col-span-2">WASM Code TTL</div>
              <div className="col-span-2">Archival ETA</div>
              <div className="col-span-1">Status</div>
              <div className="col-span-2 text-right">Action</div>
            </div>

            <div className="divide-y divide-black/10">
              {watchlist.map((item) => {
                const st = STATUS_STYLE[item.status];
                return (
                  <div
                    key={item.contractId}
                    className="grid grid-cols-1 items-center gap-4 py-5 md:grid-cols-12"
                  >
                    <div className="md:col-span-3">
                      <div className="font-medium text-[#09090b]">{item.name}</div>
                      <div className="mono mt-0.5 text-xs text-black/50">
                        {item.contractId.slice(0, 8)}…{item.contractId.slice(-6)} · {item.category}
                      </div>
                    </div>
                    <div className="md:col-span-2">
                      <div className="tabular-nums text-base font-medium text-[#09090b]">
                        {item.instanceDaysLeft} days
                      </div>
                      <div className="mono text-[11px] text-black/45">
                        #{fmtInt(item.instanceLiveUntil ?? 0)}
                      </div>
                    </div>
                    <div className="md:col-span-2">
                      <div className="tabular-nums text-base font-medium text-[#09090b]">
                        {item.codeDaysLeft !== null ? `${item.codeDaysLeft} days` : "Native SAC"}
                      </div>
                      <div className="mono text-[11px] text-black/45">
                        {item.wasmSizeBytes
                          ? `${(item.wasmSizeBytes / 1024).toFixed(1)} KB WASM`
                          : "Built-in host"}
                      </div>
                    </div>
                    <div className="md:col-span-2">
                      <div className="tabular-nums text-sm font-medium text-[#09090b]">
                        {item.estimatedArchivalDate ?? "Archived"}
                      </div>
                      <div className="mono text-[11px] text-black/45">
                        {fmtInt(item.effectiveLedgersLeft)} ledgers
                      </div>
                    </div>
                    <div className="md:col-span-1">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${st.bg} ${st.text}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} />
                        {item.status}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 md:col-span-2 md:justify-end">
                      <button
                        onClick={() => onOpenRestore(item.contractId, item.network)}
                        className="rounded-lg bg-[#09090b] px-3.5 py-2 text-xs font-medium text-white transition hover:bg-black/80"
                      >
                        Build XDR
                      </button>
                      <a
                        href={item.explorerUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-lg border border-black/15 p-2 text-black/70 transition hover:bg-black/5"
                        title="Open on Stellar Expert"
                      >
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </a>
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
