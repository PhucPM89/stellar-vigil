import { Contract, xdr, rpc } from "@stellar/stellar-sdk";
import { VIGIL_DEPLOYMENT } from "@/lib/deployment";

export type StellarNet = "mainnet" | "testnet";

export interface ContractXRay {
  contractId: string;
  network: StellarNet;
  name?: string;
  category?: string;
  latestLedger: number;
  protocolVersion: number;
  status: "ALIVE" | "EXPIRING" | "CRITICAL" | "ARCHIVED";
  executableType: "WASM" | "STELLAR_ASSET" | "UNKNOWN";
  instanceLiveUntil: number | null;
  instanceLedgersLeft: number;
  instanceDaysLeft: number;
  instanceStorageKeys: number;
  codeLiveUntil: number | null;
  codeLedgersLeft: number | null;
  codeDaysLeft: number | null;
  wasmSizeBytes: number | null;
  wasmHashHex: string | null;
  effectiveLedgersLeft: number;
  effectiveDaysLeft: number;
  estimatedArchivalDate: string | null;
  instanceFootprintB64: string;
  codeFootprintB64: string | null;
  explorerUrl: string;
}

const SECONDS_PER_LEDGER = 5.2;

export function getServer(network: StellarNet): rpc.Server {
  return new rpc.Server(
    network === "mainnet"
      ? VIGIL_DEPLOYMENT.mainnetRpcUrl
      : VIGIL_DEPLOYMENT.testnetRpcUrl
  );
}

export async function inspectContractTtl(
  contractId: string,
  network: StellarNet,
  meta?: { name?: string; category?: string },
  cachedLatest?: { sequence: number; protocolVersion: number | string }
): Promise<ContractXRay> {
  const server = getServer(network);
  const latest = cachedLatest ?? (await server.getLatestLedger());
  const protocolVer = Number(latest.protocolVersion);
  const instKey = new Contract(contractId).getFootprint();
  const instKeyB64 = instKey.toXDR("base64");
  const explorerBase =
    network === "mainnet"
      ? "https://stellar.expert/explorer/public/contract"
      : "https://stellar.expert/explorer/testnet/contract";

  const res = await server.getLedgerEntries(instKey);
  const entry = res.entries?.[0];

  if (!entry) {
    return {
      contractId,
      network,
      name: meta?.name,
      category: meta?.category,
      latestLedger: latest.sequence,
      protocolVersion: protocolVer,
      status: "ARCHIVED",
      executableType: "UNKNOWN",
      instanceLiveUntil: null,
      instanceLedgersLeft: 0,
      instanceDaysLeft: 0,
      instanceStorageKeys: 0,
      codeLiveUntil: null,
      codeLedgersLeft: null,
      codeDaysLeft: null,
      wasmSizeBytes: null,
      wasmHashHex: null,
      effectiveLedgersLeft: 0,
      effectiveDaysLeft: 0,
      estimatedArchivalDate: null,
      instanceFootprintB64: instKeyB64,
      codeFootprintB64: null,
      explorerUrl: `${explorerBase}/${contractId}`,
    };
  }

  const instLiveUntil = entry.liveUntilLedgerSeq ?? 0;
  const instRem = Math.max(0, instLiveUntil - latest.sequence);
  const instDays = Number(((instRem * SECONDS_PER_LEDGER) / 86400).toFixed(1));

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const valAny = entry.val as any;
  const inst = valAny?.value?.val?.instance;
  const exec = inst?.executable;
  const storageKeys = Array.isArray(inst?.storage) ? inst.storage.length : 0;

  let executableType: "WASM" | "STELLAR_ASSET" | "UNKNOWN" = "STELLAR_ASSET";
  let codeLiveUntil: number | null = null;
  let codeRem: number | null = null;
  let codeDays: number | null = null;
  let wasmSizeBytes: number | null = null;
  let wasmHashHex: string | null = null;
  let codeFootprintB64: string | null = null;

  const rawExec = exec?.toXdrObject ? exec.toXdrObject() : exec;
  const wasmHashBuf =
    (typeof rawExec?.wasmHash === "function" ? rawExec.wasmHash() : rawExec?.wasmHash) ??
    (typeof exec?.wasmHash === "function" ? exec.wasmHash() : exec?.wasmHash) ??
    exec?.value ??
    null;

  if (wasmHashBuf && (wasmHashBuf instanceof Uint8Array || Buffer.isBuffer(wasmHashBuf))) {
    executableType = "WASM";
    const h = Buffer.from(wasmHashBuf);
    wasmHashHex = h.toString("hex");
    const codeKey = xdr.LedgerKey.contractCode(
      new xdr.LedgerKeyContractCode({ hash: h })
    );
    codeFootprintB64 = codeKey.toXDR("base64");
    const cres = await server.getLedgerEntries(codeKey);
    const ce = cres.entries?.[0];
    if (ce) {
      codeLiveUntil = ce.liveUntilLedgerSeq ?? 0;
      codeRem = Math.max(0, codeLiveUntil - latest.sequence);
      codeDays = Number(((codeRem * SECONDS_PER_LEDGER) / 86400).toFixed(1));
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const cVal = ce.val as any;
      wasmSizeBytes = cVal?.value?.code?.length ?? null;
    } else {
      codeLiveUntil = 0;
      codeRem = 0;
      codeDays = 0;
    }
  }

  // A Soroban WASM contract fails if EITHER its Instance OR its WASM Code archives!
  const effRem = codeRem !== null ? Math.min(instRem, codeRem) : instRem;
  const effDays = Number(((effRem * SECONDS_PER_LEDGER) / 86400).toFixed(1));
  const status: ContractXRay["status"] =
    effRem <= 0
      ? "ARCHIVED"
      : effDays < 14
        ? "CRITICAL"
        : effDays < 75
          ? "EXPIRING"
          : "ALIVE";

  const etaMs = Date.now() + effRem * SECONDS_PER_LEDGER * 1000;
  const estimatedArchivalDate = effRem > 0 ? new Date(etaMs).toISOString().slice(0, 10) : null;

  return {
    contractId,
    network,
    name: meta?.name,
    category: meta?.category,
    latestLedger: latest.sequence,
    protocolVersion: protocolVer,
    status,
    executableType,
    instanceLiveUntil: instLiveUntil,
    instanceLedgersLeft: instRem,
    instanceDaysLeft: instDays,
    instanceStorageKeys: storageKeys,
    codeLiveUntil,
    codeLedgersLeft: codeRem,
    codeDaysLeft: codeDays,
    wasmSizeBytes,
    wasmHashHex,
    effectiveLedgersLeft: effRem,
    effectiveDaysLeft: effDays,
    estimatedArchivalDate,
    instanceFootprintB64: instKeyB64,
    codeFootprintB64,
    explorerUrl: `${explorerBase}/${contractId}`,
  };
}
