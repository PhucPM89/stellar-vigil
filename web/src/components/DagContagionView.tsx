"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  Copy,
  GitBranch,
  Loader2,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Wallet,
} from "lucide-react";
import type { ContractDagXRay, WalletPositionTtl } from "@/lib/dag";
import { fmtInt, fmtXlm } from "@/lib/deployment";
import type { StellarNet } from "@/lib/stellar";

const DAG_PRESETS = [
  {
    name: "Aquarius Router",
    hint: "169d → 0.0d SwapRouter",
    contractId: "CBQDHNBFBZYE4MKPWBSJOPIYLW4SFSXAXUTSXJN76GNKYVYPCKWC6QUK",
  },
  {
    name: "Blend Fixed Pool",
    hint: "31.8d → 0.0d PoolFact + 6.2d BLND",
    contractId: "CAJJZSGMMM3PD7N33TAPHGBUGTB43OC73HVIK2L2G6BNGGGYOSSYBXBD",
  },
  {
    name: "Reflector FX Oracle",
    hint: "56.4d → 6.6d retention",
    contractId: "CBKGPWGKSKZF52CFHMTRR23TBWTPMRDIYZ4O2P5VS65BMHYH4DXMCJZC",
  },
  {
    name: "Soroswap Router",
    hint: "65.7d → 64.5d Factory",
    contractId: "CAG5LRYQ5JVEUI5TEID72EYOVX44TTUJT5BQR2J6J77FH65PCCFAJDDH",
  },
];

const WALLET_PRESETS = [
  {
    name: "Blend Backstop Vault",
    tag: "3.03M BLND Persistent Entry",
    address: "CAQQR5SWBXKIGZKPBZDH3KM5GQ5GUTPKB7JAFCINLZBC5WXPJKRG3IM7",
  },
  {
    name: "Blend Fixed Pool",
    tag: "Pool Token Balances",
    address: "CAJJZSGMMM3PD7N33TAPHGBUGTB43OC73HVIK2L2G6BNGGGYOSSYBXBD",
  },
];

function badgeTone(status: string) {
  if (status === "ARCHIVED") return "border-rose-500/40 bg-rose-500/15 text-rose-300";
  if (status === "CRITICAL") return "border-rose-500/40 bg-rose-500/15 text-rose-300";
  if (status === "EXPIRING") return "border-amber-500/40 bg-amber-500/15 text-amber-300";
  return "border-emerald-500/35 bg-emerald-500/15 text-emerald-300";
}

export function DagContagionView({
  compact = false,
  onJumpToDag,
}: {
  compact?: boolean;
  onJumpToDag?: () => void;
}) {
  const [contractId, setContractId] = useState(DAG_PRESETS[0].contractId);
  const [network, setNetwork] = useState<StellarNet>("mainnet");
  const [dag, setDag] = useState<ContractDagXRay | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // Whole-DAG Rescue XDR state
  const [buildingXdr, setBuildingXdr] = useState<"restore" | "extend" | null>(null);
  const [rescueXdr, setRescueXdr] = useState<{
    mode: string;
    footprintCount: number;
    simulatedResourceFeeStroops: string | null;
    simulationStatus: string;
    simulationNote: string;
    unsignedEnvelopeXdr: string;
  } | null>(null);
  const [copiedXdr, setCopiedXdr] = useState(false);
  const [copiedBadge, setCopiedBadge] = useState(false);

  // Wallet Persistent Position Scanner state
  const [walletAddr, setWalletAddr] = useState(WALLET_PRESETS[0].address);
  const [walletLoading, setWalletLoading] = useState(false);
  const [walletData, setWalletData] = useState<{
    holderAddress: string;
    latestLedger: number;
    positions: WalletPositionTtl[];
    checkedTokens: number;
  } | null>(null);
  const [walletErr, setWalletErr] = useState<string | null>(null);
  const [walletXdr, setWalletXdr] = useState<{
    footprintCount: number;
    simulatedResourceFeeStroops: string | null;
    unsignedEnvelopeXdr: string;
  } | null>(null);

  async function scanDag(cid: string, net: StellarNet) {
    setLoading(true);
    setErr(null);
    setRescueXdr(null);
    try {
      const r = await fetch(
        `/api/xray/dag?contractId=${encodeURIComponent(cid.trim())}&network=${net}`,
        { cache: "no-store" }
      );
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "DAG scan failed");
      setDag(d);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "DAG scan failed");
    } finally {
      setLoading(false);
    }
  }

  async function scanWallet(addr: string) {
    setWalletLoading(true);
    setWalletErr(null);
    setWalletXdr(null);
    try {
      const r = await fetch(`/api/xray/wallet?address=${encodeURIComponent(addr.trim())}`, {
        cache: "no-store",
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Wallet position scan failed");
      setWalletData(d);
    } catch (e) {
      setWalletErr(e instanceof Error ? e.message : "Wallet scan failed");
    } finally {
      setWalletLoading(false);
    }
  }

  async function buildWholeDagRescue(mode: "restore" | "extend") {
    if (!dag) return;
    const keys =
      mode === "restore"
        ? dag.rescueFootprints.restoreKeysB64
        : dag.rescueFootprints.extendKeysB64;
    if (keys.length === 0) return;
    setBuildingXdr(mode);
    try {
      const r = await fetch("/api/xray/build-xdr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contractId: dag.rootContractId,
          network: dag.network,
          mode,
          extendTo: 500_000,
          footprintsB64: keys,
        }),
      });
      const d = await r.json();
      if (r.ok) setRescueXdr(d);
    } finally {
      setBuildingXdr(null);
    }
  }

  async function buildWalletRescueXdr() {
    if (!walletData || walletData.positions.length === 0) return;
    const r = await fetch("/api/xray/build-xdr", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        network: "mainnet",
        mode: "extend",
        extendTo: 500_000,
        footprintsB64: walletData.positions.map((p) => p.footprintB64),
      }),
    });
    const d = await r.json();
    if (r.ok) setWalletXdr(d);
  }

  useEffect(() => {
    scanDag(DAG_PRESETS[0].contractId, "mainnet");
    if (!compact) {
      scanWallet(WALLET_PRESETS[0].address);
    }
  }, [compact]);

  const badgeMd = dag
    ? `[![Vigil DAG TTL](https://stellar-vigil.vercel.app/api/badge/${dag.rootContractId}?network=${dag.network}&graph=1)](https://stellar-vigil.vercel.app)`
    : "";

  return (
    <div className="space-y-8">
      {/* MAIN DAG CONTAGION SCANNER CARD */}
      <div className="rounded-2xl border border-white/10 bg-[#0d0e12] p-6 text-white shadow-2xl sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.18em] text-rose-400">
              <GitBranch className="h-3.5 w-3.5 shrink-0" />
              <span>Live Mainnet XDR Dependency-Graph Contagion Scanner (Depth-2 DAG)</span>
            </div>
            <h2 className="mt-2 text-2xl font-medium tracking-tight text-white sm:text-3xl">
              Your contract has 169 days left. Its dependency died today.
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-stone-400">
              Vigil parses raw on-chain <code className="text-stone-200">ContractInstance</code> XDR storage
              recursively to uncover every embedded Router, Factory, Oracle, Backstop, and Token contract —
              computing <strong className="text-white">True Graph Survival TTL</strong> instead of deceptive self-only TTL.
            </p>
          </div>
          {compact && onJumpToDag && (
            <button
              onClick={onJumpToDag}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-white/10"
            >
              Full DAG + Wallet Scanner
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Presets */}
        <div className="mt-5 flex flex-wrap gap-2">
          {DAG_PRESETS.map((p) => (
            <button
              key={p.contractId}
              type="button"
              onClick={() => {
                setContractId(p.contractId);
                setNetwork("mainnet");
                scanDag(p.contractId, "mainnet");
              }}
              className={`rounded-lg border px-3 py-1.5 font-mono text-xs transition ${
                contractId === p.contractId
                  ? "border-rose-400/70 bg-rose-500/15 text-white"
                  : "border-white/10 bg-[#09090b] text-stone-400 hover:border-white/25 hover:text-white"
              }`}
            >
              <span>{p.name}</span>
              <span className="ml-1.5 text-stone-500">· {p.hint}</span>
            </button>
          ))}
        </div>

        {/* Search Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            scanDag(contractId, network);
          }}
          className="mt-4 flex flex-col gap-3 sm:flex-row"
        >
          <select
            value={network}
            onChange={(e) => setNetwork(e.target.value as StellarNet)}
            aria-label="Network"
            className="rounded-lg border border-white/12 bg-[#09090b] px-3 py-2.5 font-mono text-xs text-stone-200"
          >
            <option value="mainnet">Mainnet</option>
            <option value="testnet">Testnet</option>
          </select>
          <input
            type="text"
            value={contractId}
            onChange={(e) => setContractId(e.target.value)}
            placeholder="Paste any Soroban C... contract ID to trace its full dependency DAG"
            className="min-w-0 flex-1 rounded-lg border border-white/12 bg-[#09090b] px-3.5 py-2.5 font-mono text-xs text-white focus:border-emerald-400 focus:outline-none sm:text-sm"
          />
          <button
            type="submit"
            disabled={loading}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-white px-5 py-2.5 text-sm font-semibold text-[#09090b] transition hover:bg-stone-200 disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            {loading ? "Tracing DAG…" : "Trace Contagion"}
          </button>
        </form>

        {err && (
          <div className="mt-4 rounded-xl border border-rose-500/40 bg-rose-950/30 p-3.5 font-mono text-xs text-rose-200">
            {err}
          </div>
        )}

        {dag && (
          <div className="mt-6 space-y-5">
            {/* 4 Shock Summary Metrics */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-white/10 bg-[#09090b] p-4">
                <div className="font-mono text-[10px] uppercase tracking-widest text-stone-400">
                  Self Contract TTL
                </div>
                <div className="tabular-nums mt-1.5 text-2xl font-semibold text-white">
                  {dag.selfDaysLeft}d
                </div>
                <div className="mt-0.5 font-mono text-[11px] text-stone-500">
                  {fmtInt(dag.selfLedgersLeft)} ledgers
                </div>
              </div>

              <div
                className={`rounded-xl border p-4 ${
                  dag.contagionSeverity === "DEAD_DEPENDENCY" || dag.contagionSeverity === "CRITICAL"
                    ? "border-rose-500/45 bg-rose-950/25"
                    : dag.contagionSeverity === "WARNING"
                      ? "border-amber-500/40 bg-amber-950/20"
                      : "border-emerald-500/35 bg-emerald-950/15"
                }`}
              >
                <div className="font-mono text-[10px] uppercase tracking-widest text-rose-300">
                  True Graph Survival TTL
                </div>
                <div
                  className={`tabular-nums mt-1.5 text-2xl font-semibold ${
                    dag.graphSurvivalDays === 0
                      ? "text-rose-400"
                      : dag.graphSurvivalDays < 14
                        ? "text-amber-300"
                        : "text-emerald-400"
                  }`}
                >
                  {dag.graphSurvivalDays}d
                </div>
                <div className="mt-0.5 truncate font-mono text-[11px] text-stone-300">
                  Bottleneck: {dag.weakestLink.role} (depth {dag.weakestLink.depth})
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#09090b] p-4">
                <div className="font-mono text-[10px] uppercase tracking-widest text-stone-400">
                  Discovered DAG Nodes
                </div>
                <div className="tabular-nums mt-1.5 text-2xl font-semibold text-white">
                  {dag.totalNodesScanned}{" "}
                  <span className="text-sm font-normal text-stone-400">contracts</span>
                </div>
                <div className="mt-0.5 font-mono text-[11px] text-stone-400">
                  {dag.archivedNodesCount} archived · {dag.expiringNodesCount} short-fuse
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#09090b] p-4">
                <div className="font-mono text-[10px] uppercase tracking-widest text-stone-400">
                  Live {dag.network} Ledger
                </div>
                <div className="tabular-nums mt-1.5 text-2xl font-semibold text-sky-400">
                  #{fmtInt(dag.latestLedger)}
                </div>
                <div className="mt-0.5 font-mono text-[11px] text-stone-400">
                  Protocol {dag.protocolVersion} · XDR live
                </div>
              </div>
            </div>

            {/* Dependency Tree Table */}
            <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#09090b]">
              <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 font-mono text-[10px] uppercase tracking-wider text-stone-400">
                    <th className="px-4 py-3">DAG Role / Depth</th>
                    <th className="px-4 py-3">Contract ID</th>
                    <th className="px-4 py-3">Instance TTL</th>
                    <th className="px-4 py-3">WASM Code TTL</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {dag.nodes.map((n) => {
                    const isWeakest = n.contractId === dag.weakestLink.contractId;
                    return (
                      <tr
                        key={n.contractId}
                        className={isWeakest && dag.contagionDetected ? "bg-rose-950/20" : ""}
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <span
                              className="font-mono text-[10px] text-stone-500"
                              style={{ paddingLeft: `${n.depth * 12}px` }}
                            >
                              {n.depth === 0 ? "ROOT" : n.depth === 1 ? "├─" : "└──"}
                            </span>
                            <span className="font-mono font-medium text-white">{n.role}</span>
                            {isWeakest && dag.contagionDetected && (
                              <span className="rounded bg-rose-500/20 px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase text-rose-300">
                                Weakest Link
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <a
                            href={n.explorerUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-mono text-stone-300 hover:text-white"
                          >
                            {n.contractId.slice(0, 8)}…{n.contractId.slice(-6)}
                            <ArrowUpRight className="h-3 w-3 text-stone-500" />
                          </a>
                        </td>
                        <td className="px-4 py-3 font-mono tabular-nums">
                          <span
                            className={
                              n.instanceDaysLeft === 0
                                ? "font-semibold text-rose-400"
                                : n.instanceDaysLeft < 14
                                  ? "font-semibold text-amber-300"
                                  : "text-stone-200"
                            }
                          >
                            {n.instanceDaysLeft}d
                          </span>
                          <span className="ml-1.5 text-[10px] text-stone-500">
                            ({fmtInt(n.instanceLedgersLeft)})
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono tabular-nums text-stone-300">
                          {n.codeDaysLeft !== null ? (
                            <>
                              <span className={n.codeDaysLeft === 0 ? "font-semibold text-rose-400" : ""}>
                                {n.codeDaysLeft}d
                              </span>
                              <span className="ml-1.5 text-[10px] text-stone-500">
                                {n.wasmHashPrefix}
                              </span>
                            </>
                          ) : (
                            <span className="text-stone-500">NATIVE SAC</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold ${badgeTone(
                              n.status
                            )}`}
                          >
                            {n.status === "ARCHIVED" ? (
                              <ShieldAlert className="h-3 w-3" />
                            ) : n.status === "ALIVE" ? (
                              <ShieldCheck className="h-3 w-3" />
                            ) : (
                              <AlertTriangle className="h-3 w-3" />
                            )}
                            {n.status}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* 1-Click Whole-DAG Rescue XDR + Graph SVG Badge */}
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/10 bg-[#09090b] p-4">
              <div className="flex flex-wrap items-center gap-2.5">
                {dag.rescueFootprints.restoreKeysB64.length > 0 && (
                  <button
                    type="button"
                    disabled={buildingXdr !== null}
                    onClick={() => buildWholeDagRescue("restore")}
                    className="inline-flex items-center gap-2 rounded-lg bg-rose-500 px-4 py-2 text-xs font-semibold text-white transition hover:bg-rose-400 disabled:opacity-50"
                  >
                    {buildingXdr === "restore" ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    Build Whole-DAG Restore XDR ({dag.rescueFootprints.restoreKeysB64.length} archived keys)
                  </button>
                )}
                {dag.rescueFootprints.extendKeysB64.length > 0 && (
                  <button
                    type="button"
                    disabled={buildingXdr !== null}
                    onClick={() => buildWholeDagRescue("extend")}
                    className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-xs font-semibold text-[#09090b] transition hover:bg-stone-200 disabled:opacity-50"
                  >
                    {buildingXdr === "extend" ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <ShieldCheck className="h-3.5 w-3.5" />
                    )}
                    Build Whole-DAG Extend XDR ({dag.rescueFootprints.extendKeysB64.length} keys · +500k)
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/api/badge/${dag.rootContractId}?network=${dag.network}&graph=1`}
                  alt="Live Vigil DAG Badge"
                  className="h-[22px] w-auto rounded"
                />
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(badgeMd);
                    setCopiedBadge(true);
                    setTimeout(() => setCopiedBadge(false), 1800);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 font-mono text-[11px] text-stone-200 transition hover:bg-white/10"
                >
                  {copiedBadge ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                  {copiedBadge ? "Copied DAG Badge" : "Copy DAG Badge"}
                </button>
              </div>
            </div>

            {rescueXdr && (
              <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/15 p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-mono font-semibold text-emerald-300">
                    WHOLE-DAG {rescueXdr.mode.toUpperCase()} XDR · {rescueXdr.footprintCount} LEDGER KEYS ·{" "}
                    {rescueXdr.simulatedResourceFeeStroops
                      ? `Simulated Fee: ${fmtXlm(rescueXdr.simulatedResourceFeeStroops, 5)} XLM`
                      : rescueXdr.simulationStatus}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(rescueXdr.unsignedEnvelopeXdr);
                      setCopiedXdr(true);
                      setTimeout(() => setCopiedXdr(false), 1800);
                    }}
                    className="inline-flex items-center gap-1 rounded border border-emerald-400/40 px-2.5 py-1 font-mono text-[11px] text-emerald-200 hover:bg-emerald-500/20"
                  >
                    {copiedXdr ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    {copiedXdr ? "Copied XDR" : "Copy Base64 XDR"}
                  </button>
                </div>
                <div className="mt-1.5 text-stone-300">{rescueXdr.simulationNote}</div>
                <pre className="mt-2 max-h-24 overflow-auto break-all rounded-lg bg-[#09090b] p-2.5 font-mono text-[10px] text-stone-300">
                  {rescueXdr.unsignedEnvelopeXdr}
                </pre>
              </div>
            )}
          </div>
        )}
      </div>

      {/* PERSONAL / VAULT PERSISTENT BALANCE TTL SCANNER */}
      {!compact && (
        <div className="rounded-2xl border border-white/10 bg-[#0d0e12] p-6 text-white shadow-2xl sm:p-8">
          <div className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.18em] text-sky-400">
            <Wallet className="h-3.5 w-3.5 shrink-0" />
            <span>Live Mainnet SEP-41 Persistent Position TTL Scanner</span>
          </div>
          <h3 className="mt-2 text-2xl font-medium tracking-tight text-white">
            Your individual Soroban token balances expire independently.
          </h3>
          <p className="mt-1.5 max-w-3xl text-sm text-stone-400">
            Even if a token contract stays alive, each holder&apos;s personal{" "}
            <code className="text-stone-200">Balance(address)</code> entry lives in{" "}
            <code className="text-stone-200">StorageType::Persistent</code> with its own TTL clock.
            Paste any Stellar Mainnet <code className="text-stone-200">G...</code> wallet or{" "}
            <code className="text-stone-200">C...</code> vault to inspect its live persistent balance entries:
          </p>

          <div className="mt-4 flex flex-wrap gap-2">
            {WALLET_PRESETS.map((w) => (
              <button
                key={w.address}
                type="button"
                onClick={() => {
                  setWalletAddr(w.address);
                  scanWallet(w.address);
                }}
                className={`rounded-lg border px-3 py-1.5 font-mono text-xs transition ${
                  walletAddr === w.address
                    ? "border-sky-400/70 bg-sky-500/15 text-white"
                    : "border-white/10 bg-[#09090b] text-stone-400 hover:text-white"
                }`}
              >
                {w.name} <span className="text-stone-500">· {w.tag}</span>
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              scanWallet(walletAddr);
            }}
            className="mt-4 flex flex-col gap-3 sm:flex-row"
          >
            <input
              type="text"
              value={walletAddr}
              onChange={(e) => setWalletAddr(e.target.value)}
              placeholder="Paste any Stellar Mainnet G... or C... address"
              className="min-w-0 flex-1 rounded-lg border border-white/12 bg-[#09090b] px-3.5 py-2.5 font-mono text-xs text-white focus:border-sky-400 focus:outline-none sm:text-sm"
            />
            <button
              type="submit"
              disabled={walletLoading}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-white px-5 py-2.5 text-sm font-semibold text-[#09090b] transition hover:bg-stone-200 disabled:opacity-50"
            >
              {walletLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
              {walletLoading ? "Scanning Positions…" : "Scan Persistent Balances"}
            </button>
          </form>

          {walletErr && (
            <div className="mt-4 rounded-xl border border-rose-500/40 bg-rose-950/30 p-3 font-mono text-xs text-rose-200">
              {walletErr}
            </div>
          )}

          {walletData && (
            <div className="mt-5 space-y-4">
              {walletData.positions.length === 0 ? (
                <div className="rounded-xl border border-white/10 bg-[#09090b] p-4 font-mono text-xs text-stone-400">
                  Checked {walletData.checkedTokens} flagship Mainnet SEP-41 tokens at ledger #
                  {fmtInt(walletData.latestLedger)} — no active Soroban persistent balance entries found for this address.
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {walletData.positions.map((pos) => (
                      <div
                        key={pos.tokenContractId}
                        className="rounded-xl border border-white/10 bg-[#09090b] p-4"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-sm font-semibold text-white">
                            {pos.amountFormatted} {pos.tokenSymbol}
                          </span>
                          <span
                            className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold ${badgeTone(
                              pos.status
                            )}`}
                          >
                            {pos.daysLeft}d left · {pos.status}
                          </span>
                        </div>
                        <div className="mt-1.5 font-mono text-[11px] text-stone-400">
                          {pos.tokenName} · liveUntil #{fmtInt(pos.liveUntilLedger)} ({fmtInt(pos.ledgersLeft)} ledgers)
                        </div>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={buildWalletRescueXdr}
                    className="inline-flex items-center gap-2 rounded-lg border border-sky-400/40 bg-sky-500/15 px-4 py-2 text-xs font-semibold text-sky-200 transition hover:bg-sky-500/25"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Build 1-Click Batched ExtendFootprintTtl XDR ({walletData.positions.length} Persistent Keys)
                  </button>
                  {walletXdr && (
                    <div className="rounded-xl border border-sky-500/35 bg-sky-950/20 p-3.5 font-mono text-xs text-sky-200">
                      Simulated Fee:{" "}
                      {walletXdr.simulatedResourceFeeStroops
                        ? `${fmtXlm(walletXdr.simulatedResourceFeeStroops, 5)} XLM`
                        : "Ready"}{" "}
                      · {walletXdr.footprintCount} persistent balance key(s) bundled.
                      <pre className="mt-2 max-h-20 overflow-auto break-all rounded bg-[#09090b] p-2 text-[10px] text-stone-300">
                        {walletXdr.unsignedEnvelopeXdr}
                      </pre>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
