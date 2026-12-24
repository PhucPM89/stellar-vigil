"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight, Check, Copy, Loader2, Wallet } from "lucide-react";
import { VIGIL_DEPLOYMENT, fmtInt, fmtXlm } from "@/lib/deployment";
import type { StellarNet } from "@/lib/stellar";
import { VigilPulseArt } from "@/components/VigilPulseArt";

interface BuiltXdrPayload {
  mode: "extend" | "restore";
  network: StellarNet;
  contractId: string;
  footprintCount: number;
  footprintSummary: string[];
  extendTo: number | null;
  simulatedResourceFeeStroops: string | null;
  simulationStatus: string;
  simulationNote: string;
  unsignedEnvelopeXdr: string;
  cliCmd: string;
}

export function RestoreXdrView({
  initialContractId,
  initialNetwork,
}: {
  initialContractId: string;
  initialNetwork: StellarNet;
}) {
  const [contractId, setContractId] = useState(
    initialContractId || VIGIL_DEPLOYMENT.mainnetWatchlist[1].contractId
  );
  const [network, setNetwork] = useState<StellarNet>(initialNetwork || "mainnet");
  const [mode, setMode] = useState<"extend" | "restore">("extend");
  const [extendTo, setExtendTo] = useState(500000);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<BuiltXdrPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<"xdr" | "cli" | null>(null);
  const [walletMsg, setWalletMsg] = useState<string | null>(null);

  const signWithFreighter = async () => {
    if (!result?.unsignedEnvelopeXdr) return;
    setWalletMsg(null);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const freighter = typeof window !== "undefined" ? (window as any).freighterApi : null;
    if (!freighter || typeof freighter.signTransaction !== "function") {
      setWalletMsg(
        "Freighter extension not detected — copy the Base64 XDR or one-line Stellar CLI command below to sign from any wallet or terminal."
      );
      return;
    }
    try {
      const passphrase =
        result.network === "mainnet"
          ? "Public Global Stellar Network ; September 2015"
          : "Test SDF Network ; September 2015";
      const signed = await freighter.signTransaction(result.unsignedEnvelopeXdr, {
        networkPassphrase: passphrase,
      });
      const signedXdr = typeof signed === "string" ? signed : signed?.signedTxXdr;
      if (signedXdr) {
        navigator.clipboard?.writeText(signedXdr);
        setWalletMsg("Signed XDR copied to clipboard — ready to submit to Stellar RPC.");
      } else {
        setWalletMsg("Signing cancelled in Freighter.");
      }
    } catch (err) {
      setWalletMsg(err instanceof Error ? err.message : "Freighter signing failed.");
    }
  };

  useEffect(() => {
    if (initialContractId) setContractId(initialContractId);
    if (initialNetwork) setNetwork(initialNetwork);
  }, [initialContractId, initialNetwork]);

  const buildEnvelope = async () => {
    setBusy(true);
    setError(null);
    try {
      const resp = await fetch("/api/xray/build-xdr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contractId, network, mode, extendTo }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || "XDR build failed");
      setResult(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to construct XDR");
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    buildEnvelope();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const copyText = (val: string, kind: "xdr" | "cli") => {
    navigator.clipboard?.writeText(val);
    setCopied(kind);
    setTimeout(() => setCopied(null), 1800);
  };

  return (
    <div>
      <section className="relative overflow-hidden bg-[#09090b] pt-16 pb-20 text-white">
        <VigilPulseArt compact />
        <div className="relative mx-auto max-w-6xl px-6">
          <div className="inline-flex items-center gap-2 text-xs text-stone-400">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            <span className="mono">Operation.restoreFootprint · Operation.extendFootprintTtl</span>
          </div>
          <h1 className="mt-5 text-5xl font-medium tracking-[-0.045em] text-white sm:text-7xl">
            Restore &amp; Extend XDR
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-stone-300 sm:text-lg">
            When a Soroban contract archives, dApps break until someone constructs a valid{" "}
            <span className="mono text-white">RestoreFootprintOp</span> with exact{" "}
            <span className="mono text-white">LedgerKey</span> footprints. Vigil computes both
            Instance and WASM Code footprints and simulates exact Protocol 30 fees live on Stellar RPC.
          </p>
        </div>
      </section>

      <div className="obsidian-to-stone h-16" />

      <section className="stone-canvas pb-24 pt-6 text-[#09090b]">
        <div className="mx-auto max-w-6xl px-6">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            {/* Builder Controls */}
            <div className="rounded-2xl bg-[#0f1013] p-7 text-white shadow-2xl lg:col-span-5">
              <div className="text-xs font-medium uppercase tracking-widest text-stone-400">
                Footprint Envelope Builder
              </div>

              <div className="mt-5 space-y-5">
                <div>
                  <label className="text-xs text-stone-400">Network</label>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {(["mainnet", "testnet"] as StellarNet[]).map((n) => (
                      <button
                        key={n}
                        onClick={() => setNetwork(n)}
                        className={`rounded-lg py-2.5 text-xs font-semibold capitalize transition ${
                          network === n
                            ? "bg-white text-[#09090b]"
                            : "border border-white/15 text-stone-300 hover:bg-white/5"
                        }`}
                      >
                        Stellar {n}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-xs text-stone-400">Soroban Operation</label>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <button
                      onClick={() => setMode("extend")}
                      className={`rounded-lg py-2.5 text-xs font-semibold transition ${
                        mode === "extend"
                          ? "bg-white text-[#09090b]"
                          : "border border-white/15 text-stone-300 hover:bg-white/5"
                      }`}
                    >
                      ExtendFootprintTtl
                    </button>
                    <button
                      onClick={() => setMode("restore")}
                      className={`rounded-lg py-2.5 text-xs font-semibold transition ${
                        mode === "restore"
                          ? "bg-white text-[#09090b]"
                          : "border border-white/15 text-stone-300 hover:bg-white/5"
                      }`}
                    >
                      RestoreFootprint
                    </button>
                  </div>
                </div>

                <div>
                  <label className="text-xs text-stone-400">Target Contract ID (C...)</label>
                  <input
                    type="text"
                    value={contractId}
                    onChange={(e) => setContractId(e.target.value)}
                    className="mono mt-2 w-full rounded-lg border border-white/15 bg-white/[0.04] px-3.5 py-2.5 text-xs text-white focus:border-white/40 focus:outline-none"
                  />
                </div>

                {mode === "extend" && (
                  <div>
                    <div className="flex justify-between text-xs">
                      <span className="text-stone-400">Extend TTL To</span>
                      <span className="mono text-white">
                        {fmtInt(extendTo)} ledgers (~{((extendTo * 5.2) / 86400).toFixed(0)}d)
                      </span>
                    </div>
                    <input
                      type="range"
                      min={50000}
                      max={2500000}
                      step={50000}
                      value={extendTo}
                      onChange={(e) => setExtendTo(Number(e.target.value))}
                      className="mt-2 w-full accent-white"
                    />
                  </div>
                )}

                <button
                  disabled={busy}
                  onClick={buildEnvelope}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-white py-3 text-sm font-semibold text-[#09090b] transition hover:bg-stone-200 disabled:opacity-60"
                >
                  {busy ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Simulating on Stellar RPC…
                    </>
                  ) : (
                    `Build & Simulate ${mode === "restore" ? "RestoreFootprint" : "ExtendTTL"} XDR`
                  )}
                </button>

                {error && <div className="text-xs text-rose-300">{error}</div>}
              </div>
            </div>

            {/* Simulated Output */}
            <div className="flex flex-col justify-between rounded-2xl bg-[#0f1013] p-7 text-white shadow-2xl lg:col-span-7">
              <div>
                <div className="flex items-center justify-between border-b border-white/10 pb-4">
                  <span className="text-xs font-medium uppercase tracking-widest text-stone-400">
                    Simulated Protocol 30 Envelope
                  </span>
                  {result && (
                    <span className="rounded-full bg-emerald-500/15 px-3 py-1 text-[11px] font-semibold text-emerald-300">
                      {result.simulationStatus}
                    </span>
                  )}
                </div>

                {result ? (
                  <div className="mt-5 space-y-5">
                    <p className="text-sm text-stone-300">{result.simulationNote}</p>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                        <div className="text-xs text-stone-400">Simulated Resource Fee</div>
                        <div className="tabular-nums mt-1 text-2xl font-medium text-white">
                          {result.simulatedResourceFeeStroops
                            ? `${fmtXlm(result.simulatedResourceFeeStroops, 5)} XLM`
                            : "Template"}
                        </div>
                        <div className="mono text-[11px] text-stone-500">
                          {result.simulatedResourceFeeStroops
                            ? `${fmtInt(result.simulatedResourceFeeStroops)} stroops`
                            : "Sign with source account"}
                        </div>
                      </div>
                      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                        <div className="text-xs text-stone-400">Included LedgerKeys</div>
                        <div className="mt-1 text-sm font-medium text-white">
                          {result.footprintSummary.join(" + ")}
                        </div>
                        <div className="mono text-[11px] text-stone-500">
                          {result.footprintCount} footprint{" "}
                          {result.footprintCount === 1 ? "key" : "keys"}
                        </div>
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-xs text-stone-400">
                        <span>Unsigned Transaction Envelope (Base64 XDR)</span>
                        <button
                          onClick={() => copyText(result.unsignedEnvelopeXdr, "xdr")}
                          className="inline-flex items-center gap-1 text-white hover:text-stone-300"
                        >
                          {copied === "xdr" ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-400" /> Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" /> Copy XDR
                            </>
                          )}
                        </button>
                      </div>
                      <pre className="mono mt-2 max-h-28 overflow-auto break-all whitespace-pre-wrap rounded-xl border border-white/10 bg-black/50 p-3.5 text-[11px] text-stone-300">
                        {result.unsignedEnvelopeXdr}
                      </pre>
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-xs text-stone-400">
                        <span>One-Line Stellar CLI Equivalent</span>
                        <button
                          onClick={() => copyText(result.cliCmd, "cli")}
                          className="inline-flex items-center gap-1 text-white hover:text-stone-300"
                        >
                          {copied === "cli" ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-400" /> Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" /> Copy CLI
                            </>
                          )}
                        </button>
                      </div>
                      <pre className="mono mt-2 overflow-x-auto rounded-xl border border-white/10 bg-black/50 p-3.5 text-xs text-emerald-300">
                        {result.cliCmd}
                      </pre>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
                      <span className="text-xs text-stone-300">
                        Have Freighter installed? Sign the envelope directly in browser.
                      </span>
                      <button
                        type="button"
                        onClick={signWithFreighter}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-white/20"
                      >
                        <Wallet className="h-3.5 w-3.5" />
                        Sign with Freighter
                      </button>
                    </div>
                    {walletMsg && (
                      <div className="rounded-lg border border-amber-500/25 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
                        {walletMsg}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="py-12 text-center text-sm text-stone-500">
                    Building live Stellar RPC footprint…
                  </div>
                )}
              </div>

              <div className="mt-6 flex items-center justify-between border-t border-white/10 pt-4 text-xs text-stone-400">
                <span>Live Testnet Native L1 Proof (420,000 ledgers)</span>
                <a
                  href={VIGIL_DEPLOYMENT.ttlProof.nativeExtendExplorerUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-white hover:text-stone-300"
                >
                  Inspect TX 0bddad…245d
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
