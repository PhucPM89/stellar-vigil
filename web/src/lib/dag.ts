import { Address, Contract, StrKey, xdr } from "@stellar/stellar-sdk";
import { getServer, type StellarNet } from "@/lib/stellar";

const SECONDS_PER_LEDGER = 5.2;

export interface DagNode {
  contractId: string;
  role: string;
  depth: number;
  parentId: string | null;
  status: "ALIVE" | "EXPIRING" | "CRITICAL" | "ARCHIVED";
  executableType: "WASM" | "STELLAR_ASSET" | "UNKNOWN";
  instanceLiveUntil: number | null;
  instanceLedgersLeft: number;
  instanceDaysLeft: number;
  codeLiveUntil: number | null;
  codeLedgersLeft: number | null;
  codeDaysLeft: number | null;
  effectiveLedgersLeft: number;
  effectiveDaysLeft: number;
  wasmHashPrefix: string | null;
  wasmSizeBytes: number | null;
  instanceFootprintB64: string;
  codeFootprintB64: string | null;
  explorerUrl: string;
}

export interface DagEdge {
  from: string;
  to: string;
  keyLabel: string;
}

export interface ContractDagXRay {
  rootContractId: string;
  network: StellarNet;
  latestLedger: number;
  protocolVersion: number;
  selfLedgersLeft: number;
  selfDaysLeft: number;
  graphSurvivalLedgers: number;
  graphSurvivalDays: number;
  contagionDetected: boolean;
  contagionSeverity: "NONE" | "WARNING" | "CRITICAL" | "DEAD_DEPENDENCY";
  archivedNodesCount: number;
  expiringNodesCount: number;
  totalNodesScanned: number;
  weakestLink: {
    contractId: string;
    role: string;
    depth: number;
    daysLeft: number;
    ledgersLeft: number;
    status: DagNode["status"];
  };
  nodes: DagNode[];
  edges: DagEdge[];
  rescueFootprints: {
    restoreKeysB64: string[];
    extendKeysB64: string[];
  };
}

function classifyStatus(ledgersLeft: number, archived: boolean): DagNode["status"] {
  if (archived || ledgersLeft <= 0) return "ARCHIVED";
  if (ledgersLeft < 120_000) return "CRITICAL"; // < ~7.2 days
  if (ledgersLeft < 400_000) return "EXPIRING"; // < ~24 days
  return "ALIVE";
}

function daysFromLedgers(l: number): number {
  return Number(((Math.max(0, l) * SECONDS_PER_LEDGER) / 86400).toFixed(1));
}

function extractChildContracts(node: unknown, out: Map<string, string>, keyHint = "") {
  if (!node || typeof node !== "object") return;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const obj = node as any;
  if (typeof obj.address === "string" && obj.address.startsWith("C") && StrKey.isValidContract(obj.address)) {
    if (!out.has(obj.address)) out.set(obj.address, keyHint || "dep");
    return;
  }
  if (Array.isArray(obj)) {
    for (const item of obj) extractChildContracts(item, out, keyHint);
    return;
  }
  if (obj.key !== undefined && obj.val !== undefined) {
    let kh = keyHint;
    if (typeof obj.key?.symbol === "string") kh = obj.key.symbol;
    else if (typeof obj.key?.string === "string") kh = obj.key.string;
    else if (Array.isArray(obj.key?.vec) && typeof obj.key.vec[0]?.symbol === "string") {
      kh = obj.key.vec[0].symbol;
    }
    extractChildContracts(obj.key, out, kh);
    extractChildContracts(obj.val, out, kh);
    return;
  }
  for (const val of Object.values(obj)) {
    if (val && typeof val === "object" && !(val instanceof Uint8Array)) {
      extractChildContracts(val, out, keyHint);
    }
  }
}

async function fetchSingleNode(
  contractId: string,
  network: StellarNet,
  role: string,
  depth: number,
  parentId: string | null,
  latestSeq: number
): Promise<{ node: DagNode; children: [string, string][] }> {
  const server = getServer(network);
  const explorerBase =
    network === "mainnet"
      ? "https://stellar.expert/explorer/public/contract"
      : "https://stellar.expert/explorer/testnet/contract";
  const instKey = new Contract(contractId).getFootprint();
  const instFootprintB64 = instKey.toXDR("base64");

  const res = await server.getLedgerEntries(instKey);
  const entry = res.entries?.[0];

  if (!entry) {
    return {
      node: {
        contractId,
        role,
        depth,
        parentId,
        status: "ARCHIVED",
        executableType: "UNKNOWN",
        instanceLiveUntil: null,
        instanceLedgersLeft: 0,
        instanceDaysLeft: 0,
        codeLiveUntil: null,
        codeLedgersLeft: null,
        codeDaysLeft: null,
        effectiveLedgersLeft: 0,
        effectiveDaysLeft: 0,
        wasmHashPrefix: null,
        wasmSizeBytes: null,
        instanceFootprintB64: instFootprintB64,
        codeFootprintB64: null,
        explorerUrl: `${explorerBase}/${contractId}`,
      },
      children: [],
    };
  }

  const instLiveUntil = entry.liveUntilLedgerSeq ?? 0;
  const instRem = Math.max(0, instLiveUntil - latestSeq);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const inst = (entry.val as any)?.value?.val?.instance;
  const exec = inst?.executable;
  const hashVal = exec?.wasmHash?.value;

  let executableType: DagNode["executableType"] = "STELLAR_ASSET";
  let codeLiveUntil: number | null = null;
  let codeRem: number | null = null;
  let wasmHashPrefix: string | null = null;
  let wasmSizeBytes: number | null = null;
  let codeFootprintB64: string | null = null;

  if (hashVal && (hashVal instanceof Uint8Array || Buffer.isBuffer(hashVal))) {
    executableType = "WASM";
    const h = Buffer.from(hashVal);
    wasmHashPrefix = h.toString("hex").slice(0, 12);
    const codeKey = xdr.LedgerKey.contractCode(new xdr.LedgerKeyContractCode({ hash: h }));
    codeFootprintB64 = codeKey.toXDR("base64");
    const cres = await server.getLedgerEntries(codeKey);
    const ce = cres.entries?.[0];
    if (ce) {
      codeLiveUntil = ce.liveUntilLedgerSeq ?? 0;
      codeRem = Math.max(0, codeLiveUntil - latestSeq);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      wasmSizeBytes = (ce.val as any)?.value?.code?.length ?? null;
    } else {
      codeLiveUntil = 0;
      codeRem = 0;
    }
  }

  const effRem = codeRem !== null ? Math.min(instRem, codeRem) : instRem;
  const isArchived = effRem <= 0;

  const deps = new Map<string, string>();
  try {
    const storageJson = JSON.parse(
      JSON.stringify(inst?.storage || [], (_k, v) => (typeof v === "bigint" ? v.toString() : v))
    );
    extractChildContracts(storageJson, deps, "");
    deps.delete(contractId);
  } catch {
    // Ignore unserializable custom storage values
  }

  return {
    node: {
      contractId,
      role,
      depth,
      parentId,
      status: classifyStatus(effRem, isArchived),
      executableType,
      instanceLiveUntil: instLiveUntil,
      instanceLedgersLeft: instRem,
      instanceDaysLeft: daysFromLedgers(instRem),
      codeLiveUntil,
      codeLedgersLeft: codeRem,
      codeDaysLeft: codeRem !== null ? daysFromLedgers(codeRem) : null,
      effectiveLedgersLeft: effRem,
      effectiveDaysLeft: daysFromLedgers(effRem),
      wasmHashPrefix,
      wasmSizeBytes,
      instanceFootprintB64: instFootprintB64,
      codeFootprintB64,
      explorerUrl: `${explorerBase}/${contractId}`,
    },
    children: [...deps.entries()],
  };
}

export async function inspectContractDag(
  rootContractId: string,
  network: StellarNet,
  maxDepth = 2,
  maxNodes = 18
): Promise<ContractDagXRay> {
  const server = getServer(network);
  const latest = await server.getLatestLedger();
  const latestSeq = latest.sequence;
  const protocolVersion = Number(latest.protocolVersion);

  const visited = new Set<string>([rootContractId]);
  const nodes: DagNode[] = [];
  const edges: DagEdge[] = [];

  const rootRes = await fetchSingleNode(rootContractId, network, "ROOT", 0, null, latestSeq);
  nodes.push(rootRes.node);

  // Depth 1 discovery in parallel
  const depth1Pairs = rootRes.children.slice(0, 10);
  const depth1ToFetch: [string, string][] = [];
  for (const [cid, label] of depth1Pairs) {
    edges.push({ from: rootContractId, to: cid, keyLabel: label });
    if (!visited.has(cid) && visited.size < maxNodes) {
      visited.add(cid);
      depth1ToFetch.push([cid, label]);
    }
  }

  const depth1Results = await Promise.all(
    depth1ToFetch.map(([cid, label]) =>
      fetchSingleNode(cid, network, label, 1, rootContractId, latestSeq)
    )
  );

  const depth2ToFetch: { cid: string; label: string; parentId: string }[] = [];
  for (const r of depth1Results) {
    nodes.push(r.node);
    if (maxDepth >= 2) {
      for (const [gcid, glabel] of r.children.slice(0, 6)) {
        edges.push({ from: r.node.contractId, to: gcid, keyLabel: glabel });
        if (!visited.has(gcid) && visited.size < maxNodes) {
          visited.add(gcid);
          depth2ToFetch.push({ cid: gcid, label: glabel, parentId: r.node.contractId });
        }
      }
    }
  }

  if (depth2ToFetch.length > 0) {
    const depth2Results = await Promise.all(
      depth2ToFetch.map((item) =>
        fetchSingleNode(item.cid, network, item.label, 2, item.parentId, latestSeq)
      )
    );
    for (const r of depth2Results) {
      nodes.push(r.node);
    }
  }

  const selfLedgersLeft = rootRes.node.effectiveLedgersLeft;
  const selfDaysLeft = rootRes.node.effectiveDaysLeft;

  let weakest = nodes[0];
  for (const n of nodes) {
    if (n.effectiveLedgersLeft < weakest.effectiveLedgersLeft) {
      weakest = n;
    }
  }

  const archivedNodesCount = nodes.filter((n) => n.status === "ARCHIVED").length;
  const expiringNodesCount = nodes.filter((n) => n.status === "CRITICAL" || n.status === "EXPIRING").length;
  const contagionDetected = weakest.contractId !== rootContractId && weakest.effectiveLedgersLeft < selfLedgersLeft;

  let contagionSeverity: ContractDagXRay["contagionSeverity"] = "NONE";
  if (archivedNodesCount > 0) contagionSeverity = "DEAD_DEPENDENCY";
  else if (weakest.status === "CRITICAL") contagionSeverity = "CRITICAL";
  else if (contagionDetected && weakest.status === "EXPIRING") contagionSeverity = "WARNING";

  // Build deduplicated Whole-DAG Rescue Footprints
  const restoreSet = new Set<string>();
  const extendSet = new Set<string>();
  for (const n of nodes) {
    if (n.instanceLedgersLeft <= 0) restoreSet.add(n.instanceFootprintB64);
    else if (n.status !== "ALIVE" || n.depth === 0) extendSet.add(n.instanceFootprintB64);

    if (n.codeFootprintB64) {
      if (n.codeLedgersLeft !== null && n.codeLedgersLeft <= 0) restoreSet.add(n.codeFootprintB64);
      else if (n.status !== "ALIVE" || n.depth === 0) extendSet.add(n.codeFootprintB64);
    }
  }

  return {
    rootContractId,
    network,
    latestLedger: latestSeq,
    protocolVersion,
    selfLedgersLeft,
    selfDaysLeft,
    graphSurvivalLedgers: weakest.effectiveLedgersLeft,
    graphSurvivalDays: weakest.effectiveDaysLeft,
    contagionDetected,
    contagionSeverity,
    archivedNodesCount,
    expiringNodesCount,
    totalNodesScanned: nodes.length,
    weakestLink: {
      contractId: weakest.contractId,
      role: weakest.role,
      depth: weakest.depth,
      daysLeft: weakest.effectiveDaysLeft,
      ledgersLeft: weakest.effectiveLedgersLeft,
      status: weakest.status,
    },
    nodes,
    edges,
    rescueFootprints: {
      restoreKeysB64: [...restoreSet],
      extendKeysB64: [...extendSet],
    },
  };
}

export interface WalletPositionTtl {
  tokenName: string;
  tokenSymbol: string;
  tokenContractId: string;
  amountFormatted: string;
  rawAmount: string;
  liveUntilLedger: number;
  ledgersLeft: number;
  daysLeft: number;
  status: "ALIVE" | "EXPIRING" | "CRITICAL" | "ARCHIVED";
  footprintB64: string;
}

const MAINNET_SEP41_TOKENS = [
  { name: "Blend Token", symbol: "BLND", contractId: "CD25MNVTZDL4Y3XBCPCJXGXATV5WUHHOWMYFF4YBEGU5FCPGMYTVG5JY", decimals: 7 },
  { name: "USDC (Circle SAC)", symbol: "USDC", contractId: "CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75", decimals: 7 },
  { name: "XLM Native SAC", symbol: "XLM", contractId: "CAS3J7GYLGXMF6TDJBBYYSE3HQ6BBSMLNUQ34T6TZMYMW2EVH34XOWMA", decimals: 7 },
  { name: "Aquarius SAC", symbol: "AQUA", contractId: "CAUIKL3IYGMERDRUN6YSCLWVAKIFG5Q4YJHUKM4S4NJZQIA3BAS6OJPK", decimals: 7 },
  { name: "EURC (Circle SAC)", symbol: "EURC", contractId: "CDTKPWPLOURQA2SGTKTUQOWRCBZEORB4BWBOMJ3D3ZTQQSGE5F6JBQLV", decimals: 7 },
];

export async function inspectWalletPositions(holderAddress: string): Promise<{
  holderAddress: string;
  latestLedger: number;
  positions: WalletPositionTtl[];
  checkedTokens: number;
}> {
  const server = getServer("mainnet");
  const latest = await server.getLatestLedger();
  const latestSeq = latest.sequence;
  const holderScVal = new Address(holderAddress).toScVal();

  const keys = MAINNET_SEP41_TOKENS.map((t) => {
    const keyVal = xdr.ScVal.scvVec([xdr.ScVal.scvSymbol("Balance"), holderScVal]);
    const lk = xdr.LedgerKey.contractData(
      new xdr.LedgerKeyContractData({
        contract: new Address(t.contractId).toScAddress(),
        key: keyVal,
        durability: xdr.ContractDataDurability.persistent,
      })
    );
    return { token: t, lk, b64: lk.toXDR("base64") };
  });

  const positions: WalletPositionTtl[] = [];
  await Promise.all(
    keys.map(async ({ token, lk, b64 }) => {
      try {
        const res = await server.getLedgerEntries(lk);
        const entry = res.entries?.[0];
        if (!entry) return;
        const liveUntil = entry.liveUntilLedgerSeq ?? 0;
        const rem = Math.max(0, liveUntil - latestSeq);
        // Extract i128 amount from Balance struct map or direct i128
        let rawAmount = "0";
        try {
          const valJson = JSON.parse(
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            JSON.stringify((entry.val as any)?.value?.val, (_k, v) =>
              typeof v === "bigint" ? v.toString() : v
            )
          );
          if (typeof valJson?.i128 === "string") {
            rawAmount = valJson.i128;
          } else if (Array.isArray(valJson?.map)) {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const amtEntry = valJson.map.find((m: any) => m?.key?.symbol === "amount");
            if (amtEntry?.val?.i128) rawAmount = String(amtEntry.val.i128);
          }
        } catch {
          rawAmount = "0";
        }
        const num = Number(rawAmount) / Math.pow(10, token.decimals);
        positions.push({
          tokenName: token.name,
          tokenSymbol: token.symbol,
          tokenContractId: token.contractId,
          amountFormatted: Number.isFinite(num)
            ? num.toLocaleString("en-US", { maximumFractionDigits: 2 })
            : "0",
          rawAmount,
          liveUntilLedger: liveUntil,
          ledgersLeft: rem,
          daysLeft: daysFromLedgers(rem),
          status: classifyStatus(rem, rem <= 0),
          footprintB64: b64,
        });
      } catch {
        // Skip unsupported token entry
      }
    })
  );

  positions.sort((a, b) => a.ledgersLeft - b.ledgersLeft);
  return {
    holderAddress,
    latestLedger: latestSeq,
    positions,
    checkedTokens: MAINNET_SEP41_TOKENS.length,
  };
}
