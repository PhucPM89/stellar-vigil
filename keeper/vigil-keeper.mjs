#!/usr/bin/env node
/**
 * Vigil Standalone Permissionless Keeper Daemon (Stellar Protocol 30)
 *
 * Scans every active VigilVault policy on-chain, simulates Protocol 30 V2
 * `execute_bump()` against Soroban RPC to measure exact L1 resource fees,
 * verifies `net_profit = current_bounty - simulated_fee - base_fee > 0`,
 * and optionally signs & broadcasts profitable bumps autonomously.
 *
 * Usage:
 *   node vigil-keeper.mjs --once                  # Zero-key live profitability scan (dry-run)
 *   KEEPER_SECRET=S... node vigil-keeper.mjs --once --live
 *   KEEPER_SECRET=S... node vigil-keeper.mjs --interval 20 --live
 */

import {
  Address,
  Account,
  Contract,
  Keypair,
  Networks,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  scValToNative,
} from "@stellar/stellar-sdk";

const RPC_URL = process.env.VIGIL_RPC_URL || "https://soroban-testnet.stellar.org";
const VAULT_ID =
  process.env.VIGIL_VAULT_ID || "CA4E7LD6YPW5YRBH34UKNIXIZS7MDOB4HW3XXLL35T6UCOIA7FDJS734";
const NETWORK_PASSPHRASE = process.env.VIGIL_NETWORK_PASSPHRASE || Networks.TESTNET;
const MIN_PROFIT_STROOPS = BigInt(process.env.VIGIL_MIN_PROFIT_STROOPS || "10000"); // 0.001 XLM

const args = process.argv.slice(2);
const LIVE_MODE = args.includes("--live");
const ONCE_MODE = args.includes("--once") || !args.includes("--interval");
const intervalIdx = args.indexOf("--interval");
const INTERVAL_SEC = intervalIdx >= 0 ? Math.max(5, Number(args[intervalIdx + 1]) || 15) : 15;

const server = new rpc.Server(RPC_URL);
const vault = new Contract(VAULT_ID);

// Deterministic read-only probe account (zero funds needed for simulations)
const READ_DUMMY_PUB = "GDELKOYOIWRYWXULCADE27KACIUWUKJ732V6DTS4I2AMWSKOW2H7OQLZ";

function fmtXlm(stroops) {
  return (Number(stroops) / 1e7).toFixed(5);
}

async function simRead(method, ...callArgs) {
  const tx = new TransactionBuilder(new Account(READ_DUMMY_PUB, "0"), {
    fee: "100",
    networkPassphrase: NETWORK_PASSPHRASE,
  })
    .addOperation(vault.call(method, ...callArgs))
    .setTimeout(30)
    .build();
  const res = await server.simulateTransaction(tx);
  if (!rpc.Api.isSimulationSuccess(res) || !res.result) {
    throw new Error(res.error || `Simulation failed for ${method}`);
  }
  return scValToNative(res.result.retval);
}

async function scanOnce(keeperKp) {
  const keeperPub = keeperKp ? keeperKp.publicKey() : READ_DUMMY_PUB;
  const latest = await server.getLatestLedger();
  const stats = await simRead("get_stats");
  const policyCount = Number(stats.policy_count);

  console.log(
    `\n[Vigil Keeper] ledger=#${latest.sequence} (Protocol ${latest.protocolVersion}) | vault=${VAULT_ID.slice(0, 8)}… | policies=${policyCount} | mode=${LIVE_MODE ? "LIVE" : "DRY-RUN (0 keys)"}`
  );

  let profitable = 0;
  let executed = 0;

  for (let id = 1; id <= policyCount; id++) {
    const policy = await simRead("get_policy", nativeToScVal(BigInt(id), { type: "u64" }));
    const quote = await simRead("quote_bounty", nativeToScVal(BigInt(id), { type: "u64" }));

    const bounty = BigInt(quote.current_bounty);
    const budget = BigInt(quote.budget_remaining);
    const label = policy.label || `Policy #${id}`;

    if (quote.paused) {
      console.log(`  #${id} ${label.padEnd(32)} | SKIP (PAUSED)`);
      continue;
    }
    if (!quote.is_eligible) {
      const waitLedgers = Number(quote.next_eligible_ledger) - Number(quote.current_ledger);
      console.log(`  #${id} ${label.padEnd(32)} | COOLDOWN (${waitLedgers} ledgers left)`);
      continue;
    }
    if (budget < bounty) {
      console.log(
        `  #${id} ${label.padEnd(32)} | SKIP (UNDERFUNDED: ${fmtXlm(budget)} < ${fmtXlm(bounty)} XLM)`
      );
      continue;
    }

    // Simulate execute_bump to measure EXACT Protocol 30 resource fee before risking a stroop!
    const sourceAcct = LIVE_MODE
      ? await server.getAccount(keeperPub)
      : new Account(keeperPub, "0");
    const tx = new TransactionBuilder(sourceAcct, {
      fee: "10000",
      networkPassphrase: NETWORK_PASSPHRASE,
    })
      .addOperation(
        vault.call(
          "execute_bump",
          nativeToScVal(BigInt(id), { type: "u64" }),
          Address.fromString(keeperPub).toScVal()
        )
      )
      .setTimeout(30)
      .build();

    const sim = await server.simulateTransaction(tx);
    if (!rpc.Api.isSimulationSuccess(sim)) {
      console.log(`  #${id} ${label.padEnd(32)} | SIM_REJECTED (${sim.error})`);
      continue;
    }

    const minResourceFee = BigInt(sim.minResourceFee || "0");
    const totalFee = minResourceFee + 10000n;
    const netProfit = bounty - totalFee;

    if (netProfit < MIN_PROFIT_STROOPS) {
      console.log(
        `  #${id} ${label.padEnd(32)} | UNPROFITABLE (bounty=${fmtXlm(bounty)} fee=${fmtXlm(totalFee)} net=${fmtXlm(netProfit)} XLM)`
      );
      continue;
    }

    profitable++;
    console.log(
      `  #${id} ${label.padEnd(32)} | PROFITABLE (+${fmtXlm(netProfit)} XLM net | bounty=${fmtXlm(bounty)} - fee=${fmtXlm(totalFee)} XLM)`
    );

    if (LIVE_MODE && keeperKp) {
      const prepared = rpc.assembleTransaction(tx, sim).build();
      prepared.sign(keeperKp);
      const sent = await server.sendTransaction(prepared);
      if (sent.status === "ERROR") {
        console.log(`     -> TX ERROR: ${JSON.stringify(sent.errorResult)}`);
        continue;
      }
      let finalRes = await server.getTransaction(sent.hash);
      for (let i = 0; i < 20 && finalRes.status === "NOT_FOUND"; i++) {
        await new Promise((r) => setTimeout(r, 1000));
        finalRes = await server.getTransaction(sent.hash);
      }
      if (finalRes.status === "SUCCESS") {
        executed++;
        console.log(
          `     -> FINALIZED ledger=#${finalRes.ledger} tx=https://stellar.expert/explorer/testnet/tx/${sent.hash}`
        );
      } else {
        console.log(`     -> TX STATUS: ${finalRes.status}`);
      }
    }
  }

  console.log(
    `[Summary] scanned=${policyCount} profitable=${profitable} executed=${executed}`
  );
}

async function main() {
  let keeperKp = null;
  if (LIVE_MODE) {
    const secret = process.env.KEEPER_SECRET;
    if (!secret) {
      console.error("ERROR: --live requires KEEPER_SECRET=S... environment variable.");
      process.exit(1);
    }
    keeperKp = Keypair.fromSecret(secret);
  }

  await scanOnce(keeperKp);
  if (!ONCE_MODE) {
    console.log(`\nPolling every ${INTERVAL_SEC}s (Ctrl+C to stop)...`);
    setInterval(() => {
      scanOnce(keeperKp).catch((err) => console.error("[Keeper Error]", err.message));
    }, INTERVAL_SEC * 1000);
  }
}

main().catch((err) => {
  console.error("[Fatal]", err);
  process.exit(1);
});
