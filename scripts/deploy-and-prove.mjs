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
  if (!e) return { latestLedger: latest.sequence, instanceLiveUntil: 0, codeLiveUntil: 0, wasmSizeBytes: 0 };
  const inst = e.val.value.val.instance;
  const exec = inst.executable;
  let codeLiveUntil = 0;
  let wasmSizeBytes = 0;
  let wasmHashHex = "";
  const rawExec = exec.toXdrObject ? exec.toXdrObject() : exec;
  const wasmHashBuf =
    (typeof rawExec.wasmHash === "function" ? rawExec.wasmHash() : rawExec.wasmHash) ??
    (typeof exec.wasmHash === "function" ? exec.wasmHash() : exec.wasmHash) ??
    exec.value ??
    null;
  if (wasmHashBuf && (wasmHashBuf instanceof Uint8Array || Buffer.isBuffer(wasmHashBuf))) {
    const h = Buffer.from(wasmHashBuf);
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

function deployWasmViaCli(wasmRelPath, secretKey, label) {
  const wasmPath = path.join(ROOT, wasmRelPath);
  const out = execFileSync(
    STELLAR_BIN,
    [
      "contract",
      "deploy",
      "--wasm",
      wasmPath,
      "--source-account",
      secretKey,
      "--network",
      "testnet",
    ],
    { encoding: "utf8" }
  ).trim();
  const lines = out.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const cid = lines[lines.length - 1];
  console.log(`✅ Deployed ${label}: ${cid}`);
  return cid;
}

async function invoke(contractId, method, args, signer, desc) {
  const acc = await server.getAccount(signer.publicKey());
  const contract = new Contract(contractId);
  const tx = new TransactionBuilder(acc, {
    fee: "500000",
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
function scopeVal(name) {
  const map = { InstanceAndCode: 0, InstanceOnly: 1, CodeOnly: 2 };
  return u32(map[name] ?? 0);
}

async function main() {
  const secretsPath = path.join(ROOT, ".secrets.local.json");
  let owner, keeper;
  if (fs.existsSync(secretsPath)) {
    const s = JSON.parse(fs.readFileSync(secretsPath, "utf8"));
    owner = Keypair.fromSecret(s.ownerSecret);
    keeper = Keypair.fromSecret(s.keeperSecret);
  } else {
    owner = Keypair.random();
    keeper = Keypair.random();
    fs.writeFileSync(
      secretsPath,
      JSON.stringify({ ownerSecret: owner.secret(), keeperSecret: keeper.secret() }, null, 2)
    );
  }

  console.log("🔑 Funding Testnet Owner & Independent Keeper via Friendbot...");
  await friendbot(owner.publicKey());
  await friendbot(keeper.publicKey());
  console.log("   Owner :", owner.publicKey());
  console.log("   Keeper:", keeper.publicKey());

  const targetId =
    process.env.EXISTING_TARGET_ID ||
    deployWasmViaCli(
      "target/wasm32v1-none/release/vigil_target.wasm",
      owner.secret(),
      "VigilTargetDemo"
    );
  const vaultId =
    process.env.EXISTING_VAULT_ID ||
    deployWasmViaCli(
      "target/wasm32v1-none/release/vigil_vault.wasm",
      owner.secret(),
      "VigilVault (Protocol 30)"
    );

  const transactions = [];

  // 1. Ping target contract to create persistent state
  const rPing = await invoke(targetId, "ping", [], owner, "VigilTargetDemo.ping() — create persistent state");
  transactions.push(rPing.record);

  // Measure BEFORE TTL on target contract
  const ttlBefore = await readContractTtl(targetId);
  console.log("📏 Target TTL BEFORE VigilVault bump:", ttlBefore);

  // 2. Register Policy #1: Active Live Keeper Policy on VigilTargetDemo (interval=15 ledgers, extend_to=350,000)
  const rPol1 = await invoke(
    vaultId,
    "register_policy",
    [
      addr(owner.publicKey()),
      addr(targetId),
      addr(XLM_SAC),
      str("VigilTargetDemo — Live Keeper"),
      scopeVal("InstanceAndCode"),
      u32(350_000),   // extend_to (~21 days)
      u32(100),       // min_extension
      u32(400_000),   // max_extension
      u32(15),        // interval_ledgers (~75s so judges can execute live bumps!)
      i128(500_000),  // min_bounty = 0.05 XLM
      i128(2_500_000),// max_bounty = 0.25 XLM
      u32(30),        // ramp_ledgers
      u32(0),         // unlimited
      u32(0),         // eligible immediately
      i128(250_000_000), // 25.00 XLM reserve
    ],
    owner,
    "Register Policy #1 (Live Keeper Auction · 25 XLM)"
  );
  transactions.push(rPol1.record);

  // 3. Independent Keeper executes REAL Protocol 30 V2 cross-contract TTL bump on Policy #1!
  const rBump1 = await invoke(
    vaultId,
    "execute_bump",
    [u64(1), addr(keeper.publicKey())],
    keeper,
    "Keeper executes Policy #1 bump (Protocol 30 extend_ttl_with_limits)"
  );
  transactions.push(rBump1.record);

  // Measure AFTER TTL on target contract!
  const ttlAfter = await readContractTtl(targetId);
  console.log("🚀 Target TTL AFTER  VigilVault bump:", ttlAfter);
  console.log(
    `   DELTA: Instance +${ttlAfter.instanceLiveUntil - ttlBefore.instanceLiveUntil} ledgers | Code +${ttlAfter.codeLiveUntil - ttlBefore.codeLiveUntil} ledgers`
  );

  // 4. Register Policy #2 (Cooldown Guard: 50,000 ledger interval -> bump once -> locked for Attack Lab #1!)
  const rPol2 = await invoke(
    vaultId,
    "register_policy",
    [
      addr(owner.publicKey()),
      addr(targetId),
      addr(XLM_SAC),
      str("Cooldown Guard (Anti-Farm Proof)"),
      scopeVal("InstanceOnly"),
      u32(250_000),
      u32(100),
      u32(300_000),
      u32(50_000),
      i128(500_000),
      i128(1_000_000),
      u32(100),
      u32(0),
      u32(0),
      i128(50_000_000), // 5 XLM
    ],
    owner,
    "Register Policy #2 (Cooldown Guard · 5 XLM)"
  );
  transactions.push(rPol2.record);

  const rBump2 = await invoke(
    vaultId,
    "execute_bump",
    [u64(2), addr(keeper.publicKey())],
    keeper,
    "Keeper executes Policy #2 initial bump (arms 50k-ledger cooldown)"
  );
  transactions.push(rBump2.record);

  // 5. Register Policy #3 (Paused Reserve -> paused for Attack Lab #2!)
  const rPol3 = await invoke(
    vaultId,
    "register_policy",
    [
      addr(owner.publicKey()),
      addr(targetId),
      addr(XLM_SAC),
      str("Paused Reserve (Pause Guard Proof)"),
      scopeVal("CodeOnly"),
      u32(250_000),
      u32(100),
      u32(300_000),
      u32(100),
      i128(500_000),
      i128(1_000_000),
      u32(100),
      u32(0),
      u32(0),
      i128(50_000_000), // 5 XLM
    ],
    owner,
    "Register Policy #3 (Paused Reserve · 5 XLM)"
  );
  transactions.push(rPol3.record);

  const rPause3 = await invoke(
    vaultId,
    "pause_policy",
    [u64(3)],
    owner,
    "Owner pauses Policy #3 (arms Pause Guard)"
  );
  transactions.push(rPause3.record);

  // 6. Register Policy #4 (Underfunded Policy: budget=0.05 XLM < min_bounty=0.50 XLM -> Attack Lab #3!)
  const rPol4 = await invoke(
    vaultId,
    "register_policy",
    [
      addr(owner.publicKey()),
      addr(targetId),
      addr(XLM_SAC),
      str("Underfunded Guard (Solvency Proof)"),
      scopeVal("InstanceAndCode"),
      u32(250_000),
      u32(100),
      u32(300_000),
      u32(100),
      i128(5_000_000),  // min_bounty = 0.50 XLM
      i128(10_000_000), // max_bounty = 1.00 XLM
      u32(100),
      u32(0),
      u32(0),
      i128(500_000),    // budget = 0.05 XLM (intentionally below bounty)
    ],
    owner,
    "Register Policy #4 (Underfunded Solvency Guard · 0.05 XLM)"
  );
  transactions.push(rPol4.record);

  // 7. Execute REAL native L1 Operation.extendFootprintTtl on VigilTargetDemo!
  const accL1 = await server.getAccount(keeper.publicKey());
  const targetFootprintKey = new Contract(targetId).getFootprint();
  const l1Tx = new TransactionBuilder(accL1, {
    fee: "500000",
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(Operation.extendFootprintTtl({ extendTo: 400_000 }))
    .setTimeout(60)
    .build();
  const l1Sim = await server.simulateTransaction(
    new TransactionBuilder(accL1, { fee: "500000", networkPassphrase: Networks.TESTNET })
      .addOperation(Operation.extendFootprintTtl({ extendTo: 400_000 }))
      .setSorobanData(
        new xdr.SorobanTransactionData({
          ext: new xdr.SorobanTransactionDataExt(0),
          resources: new xdr.SorobanResources({
            footprint: new xdr.LedgerFootprint({ readOnly: [targetFootprintKey], readWrite: [] }),
            instructions: 0,
            diskReadBytes: 0,
            writeBytes: 0,
          }),
          resourceFee: xdr.Int64.fromString("0"),
        })
      )
      .setTimeout(60)
      .build()
  );
  if (rpc.Api.isSimulationSuccess(l1Sim)) {
    const l1Prep = rpc.assembleTransaction(
      new TransactionBuilder(accL1, { fee: "500000", networkPassphrase: Networks.TESTNET })
        .addOperation(Operation.extendFootprintTtl({ extendTo: 400_000 }))
        .setTimeout(60)
        .build(),
      l1Sim
    ).build();
    l1Prep.sign(keeper);
    const sRes = await server.sendTransaction(l1Prep);
    if (sRes.status !== "ERROR") {
      let gRes = await server.getTransaction(sRes.hash);
      for (let i = 0; i < 20 && gRes.status === "NOT_FOUND"; i++) {
        await new Promise((r) => setTimeout(r, 1500));
        gRes = await server.getTransaction(sRes.hash);
      }
      if (gRes.status === "SUCCESS") {
        transactions.push({
          description: "Native L1 Operation.extendFootprintTtl (400,000 ledgers)",
          method: "ExtendFootprintTtlOp",
          hash: sRes.hash,
          ledger: gRes.ledger,
          explorerUrl: `https://stellar.expert/explorer/testnet/tx/${sRes.hash}`,
        });
        console.log(`✅ [Native ExtendFootprintTtlOp] ledger=#${gRes.ledger} tx=${sRes.hash.slice(0, 12)}...`);
      }
    }
  }

  // 8. Final live solvency audit
  const vaultTtl = await readContractTtl(vaultId);
  const accAudit = await server.getAccount(owner.publicKey());
  const auditTx = new TransactionBuilder(accAudit, { fee: "100000", networkPassphrase: Networks.TESTNET })
    .addOperation(new Contract(vaultId).call("audit_solvency", addr(XLM_SAC)))
    .setTimeout(60)
    .build();
  const auditSim = await server.simulateTransaction(auditTx);
  const solvency = rpc.Api.isSimulationSuccess(auditSim) ? scValToNative(auditSim.result.retval) : null;

  const deployment = {
    deployedAt: new Date().toISOString(),
    network: "Stellar Protocol 30 Testnet",
    rpcUrl: RPC_URL,
    mainnetRpcUrl: "https://mainnet.sorobanrpc.com",
    xlmSacAddress: XLM_SAC,
    ownerAddress: owner.publicKey(),
    keeperAddress: keeper.publicKey(),
    contracts: {
      vigilVault: {
        contractId: vaultId,
        wasmSizeBytes: vaultTtl.wasmSizeBytes,
        explorerUrl: `https://stellar.expert/explorer/testnet/contract/${vaultId}`,
      },
      vigilTargetDemo: {
        contractId: targetId,
        wasmSizeBytes: ttlAfter.wasmSizeBytes,
        explorerUrl: `https://stellar.expert/explorer/testnet/contract/${targetId}`,
      },
    },
    ttlExtensionProof: {
      targetContractId: targetId,
      before: ttlBefore,
      after: ttlAfter,
      instanceDeltaLedgers: ttlAfter.instanceLiveUntil - ttlBefore.instanceLiveUntil,
      codeDeltaLedgers: ttlAfter.codeLiveUntil - ttlBefore.codeLiveUntil,
    },
    solvencySnapshot: solvency
      ? {
          liveBalanceStroops: String(solvency.live_balance),
          totalAccountedStroops: String(solvency.total_accounted),
          unattributedSurplusStroops: String(solvency.unattributed_surplus),
          isSolvent: Boolean(solvency.is_solvent),
          ledgerSequence: Number(solvency.ledger_sequence),
        }
      : null,
    transactions,
  };

  fs.mkdirSync(path.join(ROOT, "deployments"), { recursive: true });
  fs.writeFileSync(path.join(ROOT, "deployments", "testnet.json"), JSON.stringify(deployment, null, 2));
  console.log("\n🏆 DEPLOYMENT & LIVE PROTOCOL 30 PROOF SAVED TO deployments/testnet.json!");
}

main().catch((e) => {
  console.error("❌ DEPLOY FAILED:", e);
  process.exit(1);
});
