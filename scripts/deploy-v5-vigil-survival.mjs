import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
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
// Target live immutable Soroban contract on Testnet (`VigilVault`'s live `get_stats` view probe!)
const LIVE_TARGET_CONTRACT = "CDNOFNPAYKTA4FLKH6TEH3LRK4IZNIUTUYQWEF42ATIFQOFXKOXYLFTX";
const server = new rpc.Server(RPC_URL);
const sha256 = (b) => crypto.createHash("sha256").update(b).digest();

async function retry(fn, label) {
  for (let i = 1; i <= 5; i++) {
    try { return await fn(); } catch (e) {
      if (i === 5) throw e;
      await new Promise((r) => setTimeout(r, i * 2500));
    }
  }
}
async function fundKp() {
  const kp = Keypair.random();
  const r = await fetch(`https://friendbot.stellar.org?addr=${kp.publicKey()}`);
  if (!r.ok) throw new Error(`Friendbot ${r.status}`);
  await new Promise((res) => setTimeout(res, 2000));
  return kp;
}
async function sendTx(kp, op, label) {
  return retry(async () => {
    const acc = await server.getAccount(kp.publicKey());
    const built = new TransactionBuilder(acc, { fee: "5000000", networkPassphrase: Networks.TESTNET })
      .addOperation(op).setTimeout(120).build();
    const sim = await server.simulateTransaction(built);
    if (rpc.Api.isSimulationError(sim)) throw new Error(`${label} sim error: ${sim.error}`);
    const prep = await server.prepareTransaction(built);
    prep.sign(kp);
    const sent = await server.sendTransaction(prep);
    if (sent.status === "ERROR") throw new Error(`${label} send ERROR`);
    for (let i = 0; i < 45; i++) {
      await new Promise((r) => setTimeout(r, 1500));
      const res = await server.getTransaction(sent.hash);
      if (res.status === "SUCCESS") {
        console.log(`OK [${label}] TX=${sent.hash} ledger=${res.ledger} minResourceFee=${sim.minResourceFee}`);
        return { hash: sent.hash, ledger: res.ledger, minResourceFee: sim.minResourceFee, retval: res.returnValue ? scValToNative(res.returnValue) : null, raw: res };
      }
      if (res.status === "FAILED") throw new Error(`${label} FAILED`);
    }
    throw new Error(`${label} timeout`);
  }, label);
}
async function simRead(kp, cid, method, args = []) {
  const acc = await server.getAccount(kp.publicKey());
  const tx = new TransactionBuilder(acc, { fee: "100000", networkPassphrase: Networks.TESTNET })
    .addOperation(new Contract(cid).call(method, ...args)).setTimeout(30).build();
  const sim = await server.simulateTransaction(tx);
  if (!rpc.Api.isSimulationSuccess(sim) || !sim.result) throw new Error(`${method}: ${"error" in sim ? sim.error : "err"}`);
  return scValToNative(sim.result.retval);
}

async function main() {
  const wasmPath = path.join(ROOT, "target/wasm32v1-none/release/vigil_resurrection.optimized.wasm");
  const wasm = fs.readFileSync(wasmPath);
  const [sponsor, keeper] = await Promise.all([fundKp(), fundKp()]);

  await sendTx(sponsor, Operation.uploadContractWasm({ wasm }), "upload-vigil-survival");
  const wasmHash = sha256(wasm);
  const dep = await sendTx(
    sponsor,
    Operation.createCustomContract({ address: Address.fromString(sponsor.publicKey()), wasmHash, salt: crypto.randomBytes(32), constructorArgs: [] }),
    "deploy-vigil-survival"
  );
  const cid = Address.fromScVal(dep.raw.returnValue).toString();
  console.log("VigilSurvivalOracle ID:", cid);

  const latest = await server.getLatestLedger();
  const unlockLedger = latest.sequence + 3;

  const regTx = await sendTx(
    sponsor,
    new Contract(cid).call(
      "register_survival_bounty",
      Address.fromString(sponsor.publicKey()).toScVal(),
      Address.fromString(XLM_SAC).toScVal(),
      Address.fromString(LIVE_TARGET_CONTRACT).toScVal(),
      xdr.ScVal.scvSymbol("get_stats"),
      nativeToScVal("VigilVault Post-Expiry Liveness Probe", { type: "string" }),
      nativeToScVal(unlockLedger, { type: "u32" }),
      nativeToScVal(30_000_000n, { type: "i128" })
    ),
    "register-survival-bounty-1"
  );
  const bid = Number(regTx.retval);

  const salt = crypto.randomBytes(32);
  const commitHash = await simRead(keeper, cid, "preview_keeper_commit", [
    nativeToScVal(BigInt(bid), { type: "u64" }),
    Address.fromString(keeper.publicKey()).toScVal(),
    xdr.ScVal.scvBytes(salt),
  ]);
  const commitTx = await sendTx(
    keeper,
    new Contract(cid).call(
      "commit_keeper_survival",
      nativeToScVal(BigInt(bid), { type: "u64" }),
      Address.fromString(keeper.publicKey()).toScVal(),
      xdr.ScVal.scvBytes(Buffer.from(commitHash))
    ),
    "commit-keeper-survival-1"
  );

  // Wait ~15s until ledger >= unlockLedger, then prove zero-oracle live cross-contract liveness!
  await new Promise((r) => setTimeout(r, 15000));
  const claimTx = await sendTx(
    keeper,
    new Contract(cid).call(
      "claim_survival_bounty",
      nativeToScVal(BigInt(bid), { type: "u64" }),
      Address.fromString(keeper.publicKey()).toScVal(),
      xdr.ScVal.scvBytes(salt)
    ),
    "claim-zero-oracle-survival-bounty-1"
  );

  const stats = await simRead(keeper, cid, "get_stats");
  const sol = await simRead(keeper, cid, "audit_solvency", [Address.fromString(XLM_SAC).toScVal()]);
  console.log("LIVE STATS:", stats);
  console.log("SOLVENCY:", sol);
  if (!sol.is_solvent || sol.live_balance !== sol.total_accounted) throw new Error("Solvency drift!");

  const manifest = {
    version: "5.0.0",
    deployedAt: new Date().toISOString(),
    contractId: cid,
    wasmSizeBytes: wasm.length,
    targetContractProbed: LIVE_TARGET_CONTRACT,
    probeFn: "get_stats",
    unlockLedger,
    txs: {
      deploy: { hash: dep.hash, ledger: dep.ledger },
      registerBounty: { hash: regTx.hash, ledger: regTx.ledger },
      keeperCommit: { hash: commitTx.hash, ledger: commitTx.ledger },
      zeroOracleSurvivalClaim: { hash: claimTx.hash, ledger: claimTx.ledger, minResourceFee: claimTx.minResourceFee },
    },
    stats: {
      bountyCount: Number(stats.bounty_count),
      verifiedSurvivals: Number(stats.verified_survivals),
      totalRewardsPaidStroops: String(stats.total_rewards_paid),
    },
    solvency: { live: String(sol.live_balance), accounted: String(sol.total_accounted), isSolvent: Boolean(sol.is_solvent) },
  };
  fs.mkdirSync(path.join(ROOT, "deployments"), { recursive: true });
  fs.writeFileSync(path.join(ROOT, "deployments/v5-survival-oracle.json"), JSON.stringify(manifest, null, 2));
  console.log("=== VIGIL v5.0 ZERO-ORACLE SURVIVAL PROBE LIVE ON TESTNET! ===");
}

main().catch((e) => { console.error("FAILED:", e); process.exit(1); });
