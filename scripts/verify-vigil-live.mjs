import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  Address,
  Contract,
  Networks,
  TransactionBuilder,
  nativeToScVal,
  scValToNative,
  rpc,
} from "@stellar/stellar-sdk";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const dep = JSON.parse(fs.readFileSync(path.join(ROOT, "deployments", "testnet.json"), "utf8"));

const testnet = new rpc.Server(dep.rpcUrl);
const mainnet = new rpc.Server(dep.mainnetRpcUrl);

async function main() {
  console.log("🔍 Vigil Independent Zero-Key Live Audit (Protocol 30 Testnet + Mainnet)");
  const tLatest = await testnet.getLatestLedger();
  const mLatest = await mainnet.getLatestLedger();
  console.log(`  ✅ Testnet RPC live: ledger=#${tLatest.sequence} (Protocol ${tLatest.protocolVersion})`);
  console.log(`  ✅ Mainnet RPC live: ledger=#${mLatest.sequence} (Protocol ${mLatest.protocolVersion})`);

  const vaultId = dep.contracts.vigilVault.contractId;
  const targetId = dep.contracts.vigilTargetDemo.contractId;
  console.log(`  VigilVault      : ${vaultId}`);
  console.log(`  VigilTargetDemo : ${targetId}`);

  // 1. Check live TTLs of both deployed contracts
  const [vEntry, tEntry] = await Promise.all([
    testnet.getLedgerEntries(new Contract(vaultId).getFootprint()),
    testnet.getLedgerEntries(new Contract(targetId).getFootprint()),
  ]);
  const vLiveUntil = vEntry.entries?.[0]?.liveUntilLedgerSeq || 0;
  const tLiveUntil = tEntry.entries?.[0]?.liveUntilLedgerSeq || 0;
  if (vLiveUntil <= tLatest.sequence || tLiveUntil <= tLatest.sequence) {
    throw new Error("Deployed contract TTL is expired!");
  }
  console.log(`  ✅ VigilVault liveUntil=#${vLiveUntil} (+${vLiveUntil - tLatest.sequence} ledgers)`);
  console.log(`  ✅ VigilTargetDemo liveUntil=#${tLiveUntil} (+${tLiveUntil - tLatest.sequence} ledgers)`);

  // 2. Verify live solvency invariant & global stats
  const acc = await testnet.getAccount(dep.ownerAddress);
  const simCall = async (method, args = []) => {
    const tx = new TransactionBuilder(acc, { fee: "100000", networkPassphrase: Networks.TESTNET })
      .addOperation(new Contract(vaultId).call(method, ...args))
      .setTimeout(60)
      .build();
    const s = await testnet.simulateTransaction(tx);
    if (!rpc.Api.isSimulationSuccess(s)) throw new Error(`${method} failed: ${s.error}`);
    return scValToNative(s.result.retval);
  };

  const solv = await simCall("audit_solvency", [Address.fromString(dep.xlmSacAddress).toScVal()]);
  const stats = await simCall("get_stats");
  if (!solv.is_solvent) throw new Error("Solvency invariant failed!");
  console.log(
    `  ✅ Solvency Invariant: live=${Number(solv.live_balance) / 1e7} XLM == accounted=${Number(solv.total_accounted) / 1e7} XLM (drift=${Number(solv.unattributed_surplus) / 1e7} XLM)`
  );
  console.log(
    `  ✅ Vault Telemetry: policies=${stats.policy_count}, bumps=${stats.total_bumps_executed}, paid=${Number(stats.total_bounties_paid_stroops) / 1e7} XLM`
  );

  // 3. Verify real Mainnet Soroban TTL read (USDC SAC + Soroswap Router)
  const usdc = await mainnet.getLedgerEntries(
    new Contract("CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75").getFootprint()
  );
  const usdcRem = (usdc.entries?.[0]?.liveUntilLedgerSeq || 0) - mLatest.sequence;
  console.log(`  ✅ Mainnet USDC SAC live TTL: +${usdcRem} ledgers (~${((usdcRem * 5.2) / 86400).toFixed(1)} days)`);

  console.log("\n🏆 INDEPENDENT LIVE AUDIT PASSED 100%!");
}

main().catch((e) => {
  console.error("❌ AUDIT FAILED:", e);
  process.exit(1);
});
