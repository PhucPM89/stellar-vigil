import { NextResponse } from "next/server";
import {
  Address,
  Contract,
  Keypair,
  Networks,
  TransactionBuilder,
  nativeToScVal,
  scValToNative,
  rpc,
} from "@stellar/stellar-sdk";
import { VIGIL_DEPLOYMENT } from "@/lib/deployment";

export const dynamic = "force-dynamic";

const server = new rpc.Server(VIGIL_DEPLOYMENT.testnetRpcUrl);

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const policyId = Number(body.policyId) || 1;
    const vaultId = VIGIL_DEPLOYMENT.contracts.vigilVault.contractId;
    const secret = process.env.VIGIL_TESTNET_KEEPER_SECRET?.trim();

    if (!secret) {
      // Zero-secret safe fallback: run live RPC simulation proving exact auction payout
      const acc = await server.getAccount(VIGIL_DEPLOYMENT.keeperAddress);
      const tx = new TransactionBuilder(acc, {
        fee: "500000",
        networkPassphrase: Networks.TESTNET,
      })
        .addOperation(
          new Contract(vaultId).call(
            "execute_bump",
            nativeToScVal(BigInt(policyId), { type: "u64" }),
            Address.fromString(VIGIL_DEPLOYMENT.keeperAddress).toScVal()
          )
        )
        .setTimeout(60)
        .build();
      const sim = await server.simulateTransaction(tx);
      if (rpc.Api.isSimulationError(sim)) {
        return NextResponse.json({
          mode: "simulated",
          ok: false,
          error: sim.error,
          latestLedger: sim.latestLedger,
        });
      }
      const receipt = sim.result ? scValToNative(sim.result.retval) : null;
      return NextResponse.json({
        mode: "simulated",
        ok: true,
        latestLedger: sim.latestLedger,
        receipt: receipt
          ? {
              policyId: Number(receipt.policy_id),
              targetsExtended: Number(receipt.targets_extended ?? 1),
              executedLedger: Number(receipt.executed_ledger),
              overdueLedgers: Number(receipt.overdue_ledgers),
              bountyPaidStroops: String(receipt.bounty_paid),
              budgetRemainingStroops: String(receipt.budget_remaining),
              nextEligibleLedger: Number(receipt.next_eligible_ledger),
              bumpCount: Number(receipt.bump_count),
            }
          : null,
      });
    }

    const keeper = Keypair.fromSecret(secret);
    const acc = await server.getAccount(keeper.publicKey());
    const tx = new TransactionBuilder(acc, {
      fee: "500000",
      networkPassphrase: Networks.TESTNET,
    })
      .addOperation(
        new Contract(vaultId).call(
          "execute_bump",
          nativeToScVal(BigInt(policyId), { type: "u64" }),
          Address.fromString(keeper.publicKey()).toScVal()
        )
      )
      .setTimeout(60)
      .build();

    const prepared = await server.prepareTransaction(tx);
    prepared.sign(keeper);
    const sendRes = await server.sendTransaction(prepared);
    if (sendRes.status === "ERROR") {
      return NextResponse.json(
        { ok: false, error: "Transaction rejected by Testnet RPC (cooldown may be active — wait ~75s)." },
        { status: 409 }
      );
    }

    let getRes = await server.getTransaction(sendRes.hash);
    for (let i = 0; i < 25 && getRes.status === "NOT_FOUND"; i++) {
      await new Promise((r) => setTimeout(r, 1500));
      getRes = await server.getTransaction(sendRes.hash);
    }

    if (getRes.status !== "SUCCESS") {
      return NextResponse.json(
        { ok: false, error: `Transaction status=${getRes.status}`, hash: sendRes.hash },
        { status: 500 }
      );
    }

    const receipt = getRes.returnValue ? scValToNative(getRes.returnValue) : null;
    return NextResponse.json({
      mode: "live_finalized",
      ok: true,
      hash: sendRes.hash,
      ledger: getRes.ledger,
      explorerUrl: `https://stellar.expert/explorer/testnet/tx/${sendRes.hash}`,
      receipt: receipt
        ? {
            policyId: Number(receipt.policy_id),
            targetsExtended: Number(receipt.targets_extended ?? 1),
            executedLedger: Number(receipt.executed_ledger),
            overdueLedgers: Number(receipt.overdue_ledgers),
            bountyPaidStroops: String(receipt.bounty_paid),
            budgetRemainingStroops: String(receipt.budget_remaining),
            nextEligibleLedger: Number(receipt.next_eligible_ledger),
            bumpCount: Number(receipt.bump_count),
          }
        : null,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Keeper bump failed";
    return NextResponse.json({ ok: false, error: msg }, { status: 400 });
  }
}
