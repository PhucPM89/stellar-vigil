import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  Address,
  Contract,
  Keypair,
  Networks,
  Operation,
  TransactionBuilder,
  nativeToScVal,
  scValToNative,
  xdr,
  rpc,
} from "@stellar/stellar-sdk";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const RPC_URL = "https://soroban-testnet.stellar.org";
const XLM_SAC = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";
const STELLAR_BIN = "C:\\Users\\minhp\\tools\\stellar-cli\\stellar.exe";
const server = new rpc.Server(RPC_URL);

async function friendbot(pubKey) {
  const res = await fetch(`https://friendbot.stellar.org?addr=${pubKey}`);
  if (!res.ok) {
    const txt = await res.text();
    if (!txt.includes("createAccountAlreadyExist") && !txt.includes("already funded")) {
      throw new Error(`Friendbot failed for ${pubKey}: ${txt.slice(0, 140)}`);
    }
  }
}

async function readContractTtl(contractId) {
  const latest = await server.getLatestLedger();
  const res = await server.getLedgerEntries(new Contract(contractId).getFootprint());
  const e = res.entries?.[0];
  if (!e) return { latestLedger: latest.sequence, instanceLiveUntil: 0, codeLiveUntil: 0, wasmSizeBytes: 0, wasmHashHex: "" };
  const inst = e.val.value.val.instance;
  const exec = inst.executable;
  let codeLiveUntil = 0;
  let wasmSizeBytes = 0;
  let wasmHashHex = "";
  const hashVal = exec?.wasmHash?.value;
  if (hashVal && (hashVal instanceof Uint8Array || Buffer.isBuffer(hashVal))) {
    const h = Buffer.from(hashVal);
    wasmHashHex = h.toString("hex");
    const ck = xdr.LedgerKey.contractCode(new xdr.LedgerKeyContractCode({ hash: h }));
    const cres = await server.getLedgerEntries(ck);
    const ce = cres.entries?.[0];
    if (ce) {
      codeLiveUntil = ce.liveUntilLedgerSeq || 0;
      wasmSizeBytes = ce.val.value.code.length;
    }
  }
  return {
    latestLedger: latest.sequence,
    instanceLiveUntil: e.liveUntilLedgerSeq || 0,
    codeLiveUntil,
    wasmSizeBytes,
    wasmHashHex,
  };
}

function deployWasmViaCli(wasmRelPath, secretKey, label, saltHex) {
  const wasmPath = path.join(ROOT, wasmRelPath);
  const args = [
    "contract",
    "deploy",
    "--wasm",
    wasmPath,
    "--source-account",
    secretKey,
    "--network",
    "testnet",
  ];
  if (saltHex) {
    args.push("--salt", saltHex);
  }
  const out = execFileSync(STELLAR_BIN, args, { encoding: "utf8" }).trim();
  const lines = out.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const cid = lines[lines.length - 1];
  console.log(`✅ Deployed ${label}: ${cid}`);
  return cid;
}

async function invoke(contractId, method, args, signer, desc) {
  const acc = await server.getAccount(signer.publicKey());
  const contract = new Contract(contractId);
  const tx = new TransactionBuilder(acc, {
    fee: "1000000",
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(contract.call(method, ...args))
    .setTimeout(60)
    .build();

  const prepared = await server.prepareTransaction(tx);
  prepared.sign(signer);
  const sendRes = await server.sendTransaction(prepared);
  if (sendRes.status === "ERROR") {
    throw new Error(`[${desc}] sendTransaction ERROR: ${JSON.stringify(sendRes.errorResult)}`);
  }

  let getRes = await server.getTransaction(sendRes.hash);
  for (let i = 0; i < 30 && getRes.status === "NOT_FOUND"; i++) {
    await new Promise((r) => setTimeout(r, 1500));
    getRes = await server.getTransaction(sendRes.hash);
  }
  if (getRes.status !== "SUCCESS") {
    throw new Error(`[${desc}] TX ${sendRes.hash} status=${getRes.status}`);
  }
  const retval = getRes.returnValue ? scValToNative(getRes.returnValue) : null;
  const record = {
    description: desc,
    method,
    hash: sendRes.hash,
    ledger: getRes.ledger,
    explorerUrl: `https://stellar.expert/explorer/testnet/tx/${sendRes.hash}`,
  };
  console.log(`✅ [${desc}] ledger=#${getRes.ledger} tx=${sendRes.hash.slice(0, 12)}...`);
  return { record, retval };
}

function u32(n) { return nativeToScVal(Number(n), { type: "u32" }); }
function u64(n) { return nativeToScVal(BigInt(n), { type: "u64" }); }
function i128(n) { return nativeToScVal(BigInt(n), { type: "i128" }); }
function str(s) { return nativeToScVal(s, { type: "string" }); }
function addr(a) { return Address.fromString(a).toScVal(); }
function vecAddr(list) { return xdr.ScVal.scvVec(list.map((a) => addr(a))); }
function vecU64(list) { return xdr.ScVal.scvVec(list.map((n) => u64(n))); }
function scopeVal(name) {
  const map = { InstanceAndCode: 0, InstanceOnly: 1, CodeOnly: 2 };
  return u32(map[name] ?? 0);
}

async function main() {
  const secretsPath = path.join(ROOT, ".secrets.local.json");
  let s = {};
  if (fs.existsSync(secretsPath)) {
    s = JSON.parse(fs.readFileSync(secretsPath, "utf8"));
  }
  const owner = s.ownerSecret ? Keypair.fromSecret(s.ownerSecret) : Keypair.random();
  const keeper = s.keeperSecret ? Keypair.fromSecret(s.keeperSecret) : Keypair.random();
  const sponsor = s.sponsorSecret ? Keypair.fromSecret(s.sponsorSecret) : Keypair.random();
  fs.writeFileSync(
    secretsPath,
    JSON.stringify(
      {
        ownerSecret: owner.secret(),
        keeperSecret: keeper.secret(),
        sponsorSecret: sponsor.secret(),
      },
      null,
      2
    )
  );

  console.log("🔑 Funding Owner, Keeper & Public-Good Community Sponsor via Friendbot...");
  await friendbot(owner.publicKey());
  await friendbot(keeper.publicKey());
  await friendbot(sponsor.publicKey());

  const txs = [];

  // 1. Deploy VigilVault v2.0 + 3-Contract DeFi DAG targets (Router, Factory, Oracle)
  const nonceSalt = Date.now().toString(16).padStart(64, "0");
  const salt1 = ("01" + nonceSalt.slice(2));
  const salt2 = ("02" + nonceSalt.slice(2));
  const salt3 = ("03" + nonceSalt.slice(2));
  const saltVault = ("09" + nonceSalt.slice(2));

  const vaultId = deployWasmViaCli("target/wasm32v1-none/release/vigil_vault.wasm", owner.secret(), "VigilVault v2.0", saltVault);
  const routerId = deployWasmViaCli("target/wasm32v1-none/release/vigil_target.wasm", owner.secret(), "DagTarget: Router", salt1);
  const factoryId = deployWasmViaCli("target/wasm32v1-none/release/vigil_target.wasm", owner.secret(), "DagTarget: Factory", salt2);
  const oracleId = deployWasmViaCli("target/wasm32v1-none/release/vigil_target.wasm", owner.secret(), "DagTarget: Oracle", salt3);

  const vaultMeta = await readContractTtl(vaultId);
  const routerBefore = await readContractTtl(routerId);
  const factoryBefore = await readContractTtl(factoryId);
  const oracleBefore = await readContractTtl(oracleId);

  console.log("📊 DAG Before TTLs:", {
    router: routerBefore.instanceLiveUntil,
    factory: factoryBefore.instanceLiveUntil,
    oracle: oracleBefore.instanceLiveUntil,
    code: routerBefore.codeLiveUntil,
  });

  // 2. Register Policy #1: Atomic 3-Contract DeFi DAG Policy (25 XLM, interval 6 ledgers so web demo is always ready!)
  const p1 = await invoke(
    vaultId,
    "register_graph_policy",
    [
      addr(owner.publicKey()),
      vecAddr([routerId, factoryId, oracleId]),
      addr(XLM_SAC),
      str("3-Contract DeFi Protocol DAG"),
      scopeVal("InstanceAndCode"),
      u32(350_000),   // extend_to (+~21 days jump!)
      u32(10),        // min_extension
      u32(400_000),   // max_extension
      u32(6),         // interval_ledgers (~30s for live judge clicks)
      i128(1_500_000),// min_bounty = 0.15 XLM
      i128(3_000_000),// max_bounty = 0.30 XLM
      u32(60),        // ramp_ledgers
      u32(0),         // unlimited
      u32(0),         // immediate
      i128(250_000_000), // 25 XLM
    ],
    owner,
    "Register Policy #1 (Atomic 3-Contract DeFi DAG · 25 XLM)"
  );
  txs.push(p1.record);

  // 3. Community Co-Sponsor funds Policy #1 (+10 XLM via ERC-4626 shares!)
  const sp1 = await invoke(
    vaultId,
    "sponsor_policy",
    [u64(1), addr(sponsor.publicKey()), i128(100_000_000)],
    sponsor,
    "Community Sponsor co-funds Policy #1 (+10 XLM ERC-4626 shares)"
  );
  txs.push(sp1.record);

  // 4. Independent Keeper executes LIVE Atomic 3-Contract DAG Bump on Policy #1!
  const bump1 = await invoke(
    vaultId,
    "execute_bump",
    [u64(1), addr(keeper.publicKey())],
    keeper,
    "Keeper executes Atomic 3-Contract DAG Bump on Policy #1"
  );
  txs.push(bump1.record);

  const routerAfter = await readContractTtl(routerId);
  const factoryAfter = await readContractTtl(factoryId);
  const oracleAfter = await readContractTtl(oracleId);

  console.log("🚀 DAG AFTER 1-TX ATOMIC BUMP:", {
    routerDelta: routerAfter.instanceLiveUntil - routerBefore.instanceLiveUntil,
    factoryDelta: factoryAfter.instanceLiveUntil - factoryBefore.instanceLiveUntil,
    oracleDelta: oracleAfter.instanceLiveUntil - oracleBefore.instanceLiveUntil,
    codeDelta: routerAfter.codeLiveUntil - routerBefore.codeLiveUntil,
  });

  // 5. Partial Pro-Rata Sponsor Withdrawal (20% of community sponsor's shares) proving exact solvency!
  const sponsorPosBefore = sp1.retval;
  const shares20Pct = BigInt(sponsorPosBefore.shares) / 5n;
  const wd1 = await invoke(
    vaultId,
    "withdraw_sponsor",
    [u64(1), addr(sponsor.publicKey()), i128(shares20Pct)],
    sponsor,
    "Community Sponsor redeems 20% pro-rata shares (0-stroop solvency)"
  );
  txs.push(wd1.record);

  // 6. Register Policy #2 (Cooldown Guard · 50,000 ledger cooldown) & Policy #3 (Batch Sweep Target)
  const p2 = await invoke(
    vaultId,
    "register_policy",
    [
      addr(owner.publicKey()),
      addr(factoryId),
      addr(XLM_SAC),
      str("Factory Cooldown Guard"),
      scopeVal("InstanceOnly"),
      u32(360_000),
      u32(10),
      u32(400_000),
      u32(50_000),
      i128(500_000),
      i128(1_500_000),
      u32(100),
      u32(0),
      u32(0),
      i128(50_000_000), // 5 XLM
    ],
    owner,
    "Register Policy #2 (Factory Cooldown Guard · 5 XLM)"
  );
  txs.push(p2.record);

  const p3 = await invoke(
    vaultId,
    "register_policy",
    [
      addr(owner.publicKey()),
      addr(oracleId),
      addr(XLM_SAC),
      str("Oracle Batch-Sweep Guard"),
      scopeVal("InstanceAndCode"),
      u32(360_000),
      u32(10),
      u32(400_000),
      u32(20),
      i128(500_000),
      i128(1_500_000),
      u32(100),
      u32(0),
      u32(0),
      i128(50_000_000), // 5 XLM
    ],
    owner,
    "Register Policy #3 (Oracle Batch-Sweep Guard · 5 XLM)"
  );
  txs.push(p3.record);

  // 7. Execute LIVE Multi-Protocol Atomic Batch Sweep across Policy #2 + Policy #3 in 1 TX!
  const sweep = await invoke(
    vaultId,
    "execute_sweep_batch",
    [vecU64([2, 3]), addr(keeper.publicKey())],
    keeper,
    "Keeper executes 1-TX Atomic Batch Sweep (Policies #2 + #3)"
  );
  txs.push(sweep.record);

  // 8. Register Policy #4 (Paused Guard · 5 XLM) + pause
  const p4 = await invoke(
    vaultId,
    "register_policy",
    [
      addr(owner.publicKey()),
      addr(routerId),
      addr(XLM_SAC),
      str("Paused Reserve Guard"),
      scopeVal("InstanceAndCode"),
      u32(250_000),
      u32(10),
      u32(300_000),
      u32(100),
      i128(500_000),
      i128(1_000_000),
      u32(100),
      u32(0),
      u32(0),
      i128(50_000_000),
    ],
    owner,
    "Register Policy #4 (Paused Reserve Guard · 5 XLM)"
  );
  txs.push(p4.record);

  const pause4 = await invoke(vaultId, "pause_policy", [u64(4)], owner, "Owner pauses Policy #4 (arms Pause Guard)");
  txs.push(pause4.record);

  // 9. Register Policy #5 (Underfunded Solvency Guard · 0.05 XLM < 1.0 XLM bounty)
  const p5 = await invoke(
    vaultId,
    "register_policy",
    [
      addr(owner.publicKey()),
      addr(routerId),
      addr(XLM_SAC),
      str("Underfunded Solvency Guard"),
      scopeVal("InstanceAndCode"),
      u32(250_000),
      u32(10),
      u32(300_000),
      u32(100),
      i128(10_000_000),
      i128(20_000_000),
      u32(100),
      u32(0),
      u32(0),
      i128(500_000), // 0.05 XLM
    ],
    owner,
    "Register Policy #5 (Underfunded Solvency Guard · 0.05 XLM)"
  );
  txs.push(p5.record);

  // 10. Execute Native L1 Operation.extendFootprintTtl on TargetRouter (450,000 ledgers)
  const acc = await server.getAccount(keeper.publicKey());
  const footprint = new Contract(routerId).getFootprint();
  const l1Tx = new TransactionBuilder(acc, {
    fee: "1000000",
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(Operation.extendFootprintTtl({ extendTo: 450_000 }))
    .setSorobanData(
      new xdr.SorobanTransactionData({
        ext: xdr.SorobanTransactionDataExt.fromXDR(Buffer.from([0, 0, 0, 0])),
        resources: new xdr.SorobanResources({
          footprint: new xdr.LedgerFootprint({ readOnly: [footprint], readWrite: [] }),
          instructions: 0,
          diskReadBytes: 0,
          writeBytes: 0,
        }),
        resourceFee: xdr.Int64.fromString("0"),
      })
    )
    .setTimeout(60)
    .build();
  const prepL1 = await server.prepareTransaction(l1Tx);
  prepL1.sign(keeper);
  const sendL1 = await server.sendTransaction(prepL1);
  let resL1 = await server.getTransaction(sendL1.hash);
  for (let i = 0; i < 30 && resL1.status === "NOT_FOUND"; i++) {
    await new Promise((r) => setTimeout(r, 1500));
    resL1 = await server.getTransaction(sendL1.hash);
  }
  if (resL1.status !== "SUCCESS") throw new Error("L1 ExtendFootprintTtl failed");
  txs.push({
    description: "Native L1 Operation.extendFootprintTtl (450,000 ledgers)",
    method: "ExtendFootprintTtlOp",
    hash: sendL1.hash,
    ledger: resL1.ledger,
    explorerUrl: `https://stellar.expert/explorer/testnet/tx/${sendL1.hash}`,
  });
  console.log(`✅ [Native L1 ExtendFootprintTtl] ledger=#${resL1.ledger} tx=${sendL1.hash.slice(0, 12)}...`);

  // 10b. Vigil v3.0 LIVE BONDED SLA KEEPER SLASHING + AUTO-REFILL PROOF + VigilGuardAccount (__check_auth)!
  const p6 = await invoke(
    vaultId,
    "register_policy",
    [
      addr(owner.publicKey()),
      addr(routerId),
      addr(XLM_SAC),
      str("v3.0 Bonded SLA Slashing Guard"),
      scopeVal("InstanceAndCode"),
      u32(360_000),
      u32(10),
      u32(400_000),
      u32(20),
      i128(500_000),
      i128(1_500_000),
      u32(100),
      u32(0),
      u32(0),
      i128(50_000_000), // 5 XLM
    ],
    owner,
    "v3.0 · Register Policy #6 (Bonded SLA Slashing Guard · 5 XLM)"
  );
  txs.push(p6.record);

  // Sponsor acts as negligent SLA keeper bonding 10 XLM (1-ledger grace, 40% slash)
  const bond6 = await invoke(
    vaultId,
    "bond_sla_keeper",
    [addr(sponsor.publicKey()), u64(6), i128(100_000_000), u32(1), u32(4000)],
    sponsor,
    "v3.0 · SLA Keeper Bonds 10 XLM Collateral (1-ledger grace, 40% slash penalty)"
  );
  txs.push(bond6.record);

  await new Promise((r) => setTimeout(r, 7000));
  // Rival keeper rescues Policy #6 AND slashes negligent SLA keeper (4 XLM slashed -> 2 XLM rescuer bonus + 2 XLM auto-refill!)
  const slash6 = await invoke(
    vaultId,
    "execute_bump_and_slash_sla",
    [u64(6), addr(keeper.publicKey())],
    keeper,
    "v3.0 · LIVE SLA Breach Rescue & 40% Stake Slash (+2 XLM Rescuer + 2 XLM Auto-Refill!)"
  );
  txs.push(slash6.record);

  // Deploy VigilGuardAccount (__check_auth Heartbeat Smart Account) bound to Policy #1!
  const guardWasmPath = path.join(ROOT, "target/wasm32v1-none/release/vigil_guard_account.wasm");
  const guardOwnerPkHex = Buffer.from(owner.rawPublicKey()).toString("hex");
  const guardId = execFileSync(
    "C:\\Users\\minhp\\tools\\stellar-cli\\stellar.exe",
    [
      "contract", "deploy",
      "--wasm", guardWasmPath,
      "--source-account", owner.secret(),
      "--network", "testnet",
      "--",
      "--owner_ed25519_pk", guardOwnerPkHex,
      "--vigil_vault", vaultId,
      "--policy_id", "1",
    ],
    { encoding: "utf8" }
  ).trim();
  const guardSize = fs.statSync(guardWasmPath).size;
  console.log(`✅ Deployed VigilGuardAccount v3.0 (__check_auth): ${guardId} (${guardSize} B)`);

  // 11. Read live audit_solvency, compute_endowment_runway & VigilGuardAccount health via simulation
  const dummyAcc = await server.getAccount(owner.publicKey());
  const simReadVigil = async (cid, fn, args = []) => {
    const t = new TransactionBuilder(dummyAcc, { fee: "100000", networkPassphrase: Networks.TESTNET })
      .addOperation(new Contract(cid).call(fn, ...args))
      .setTimeout(30)
      .build();
    const s = await server.simulateTransaction(t);
    return scValToNative(s.result.retval);
  };
  const solv = await simReadVigil(vaultId, "audit_solvency", [addr(XLM_SAC)]);
  const runway1 = await simReadVigil(vaultId, "compute_endowment_runway", [u64(1)]);
  const guardHealthy = await simReadVigil(guardId, "check_live_health", []);
  const vStats = await simReadVigil(vaultId, "get_stats", []);
  console.log("🛡️  VigilGuardAccount Live Health:", guardHealthy, "| Policy #1 Runway:", runway1);

  const routerCurrent = await readContractTtl(routerId);

  const out = {
    version: "3.0.0",
    deployedAt: new Date().toISOString(),
    network: "Stellar Protocol 30 Testnet",
    rpcUrl: RPC_URL,
    mainnetRpcUrl: "https://mainnet.sorobanrpc.com",
    xlmSacAddress: XLM_SAC,
    ownerAddress: owner.publicKey(),
    keeperAddress: keeper.publicKey(),
    sponsorAddress: sponsor.publicKey(),
    contracts: {
      vigilVault: {
        contractId: vaultId,
        wasmSizeBytes: vaultMeta.wasmSizeBytes,
        wasmHashHex: vaultMeta.wasmHashHex,
        explorerUrl: `https://stellar.expert/explorer/testnet/contract/${vaultId}`,
      },
      vigilTargetDemo: {
        contractId: routerId,
        wasmSizeBytes: routerBefore.wasmSizeBytes,
        wasmHashHex: routerBefore.wasmHashHex,
        explorerUrl: `https://stellar.expert/explorer/testnet/contract/${routerId}`,
      },
      vigilGuardAccount: {
        contractId: guardId,
        wasmSizeBytes: guardSize,
        linkedPolicyId: 1,
        liveHealthy: Boolean(guardHealthy),
        explorerUrl: `https://stellar.expert/explorer/testnet/contract/${guardId}`,
      },
      dagTargets: [
        { role: "Router", contractId: routerId, explorerUrl: `https://stellar.expert/explorer/testnet/contract/${routerId}` },
        { role: "Factory", contractId: factoryId, explorerUrl: `https://stellar.expert/explorer/testnet/contract/${factoryId}` },
        { role: "Oracle", contractId: oracleId, explorerUrl: `https://stellar.expert/explorer/testnet/contract/${oracleId}` },
      ],
    },
    ttlExtensionProof: {
      targetContractId: routerId,
      bumpTxHash: bump1.record.hash,
      sweepBatchTxHash: sweep.record.hash,
      sponsorTxHash: sp1.record.hash,
      withdrawSponsorTxHash: wd1.record.hash,
      targetsExtendedInSingleTx: 3,
      before: {
        latestLedger: routerBefore.latestLedger,
        instanceLiveUntil: routerBefore.instanceLiveUntil,
        codeLiveUntil: routerBefore.codeLiveUntil,
        factoryInstanceLiveUntil: factoryBefore.instanceLiveUntil,
        oracleInstanceLiveUntil: oracleBefore.instanceLiveUntil,
      },
      after: {
        latestLedger: routerAfter.latestLedger,
        instanceLiveUntil: routerAfter.instanceLiveUntil,
        codeLiveUntil: routerAfter.codeLiveUntil,
        factoryInstanceLiveUntil: factoryAfter.instanceLiveUntil,
        oracleInstanceLiveUntil: oracleAfter.instanceLiveUntil,
      },
      instanceDeltaLedgers: routerAfter.instanceLiveUntil - routerBefore.instanceLiveUntil,
      factoryDeltaLedgers: factoryAfter.instanceLiveUntil - factoryBefore.instanceLiveUntil,
      oracleDeltaLedgers: oracleAfter.instanceLiveUntil - oracleBefore.instanceLiveUntil,
      codeDeltaLedgers: routerAfter.codeLiveUntil - routerBefore.codeLiveUntil,
      currentLive: routerCurrent,
    },
    v3SlaAndRunway: {
      slaBondTxHash: bond6.record.hash,
      slaSlashTxHash: slash6.record.hash,
      totalSlaSlashes: Number(vStats.total_sla_slashes ?? 0),
      totalSlaSlashedStroops: String(vStats.total_sla_slashed_stroops ?? 0),
      policy1RunwayBumpsMin: Number(runway1.guaranteed_bumps_min),
      policy1RunwayLedgersMin: Number(runway1.guaranteed_ledgers_min),
    },
    solvencySnapshot: {
      liveBalanceStroops: String(solv.live_balance),
      totalAccountedStroops: String(solv.total_accounted),
      unattributedSurplusStroops: String(solv.unattributed_surplus),
      isSolvent: Boolean(solv.is_solvent),
      ledgerSequence: Number(solv.ledger_sequence),
    },
    transactions: txs,
  };

  fs.writeFileSync(path.join(ROOT, "deployments", "testnet.json"), JSON.stringify(out, null, 2));
  console.log("\n🎉 Vigil v2.0 LIVE DEPLOYMENT COMPLETE!");
  console.log("   VigilVault v2.0:", vaultId, `(${vaultMeta.wasmSizeBytes} B WASM)`);
  console.log("   3-Contract DAG:", routerId, "|", factoryId, "|", oracleId);
  console.log("   Solvency:", out.solvencySnapshot);
}

main().catch((e) => {
  console.error("DEPLOY ERROR:", e);
  process.exit(1);
});
