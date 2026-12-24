import { NextResponse } from "next/server";
import {
  Address,
  Contract,
  Networks,
  TransactionBuilder,
  nativeToScVal,
  scValToNative,
  rpc,
} from "@stellar/stellar-sdk";
import { VIGIL_DEPLOYMENT } from "@/lib/deployment";
import { inspectContractTtl } from "@/lib/stellar";

export const dynamic = "force-dynamic";

const server = new rpc.Server(VIGIL_DEPLOYMENT.testnetRpcUrl);

export async function GET() {
  try {
    const vaultId = VIGIL_DEPLOYMENT.contracts.vigilVault.contractId;
    const targetId = VIGIL_DEPLOYMENT.contracts.vigilTargetDemo.contractId;
    const acc = await server.getAccount(VIGIL_DEPLOYMENT.ownerAddress);

    const sim = async (method: string, args: ReturnType<typeof nativeToScVal>[] = []) => {
      const tx = new TransactionBuilder(acc, {
        fee: "100000",
        networkPassphrase: Networks.TESTNET,
      })
        .addOperation(new Contract(vaultId).call(method, ...args))
        .setTimeout(60)
        .build();
      const r = await server.simulateTransaction(tx);
      if (!rpc.Api.isSimulationSuccess(r) || !r.result) {
        throw new Error(`${method}: ${rpc.Api.isSimulationError(r) ? r.error : "no result"}`);
      }
      return scValToNative(r.result.retval);
    };

    const [stats, solvency, vaultXray, targetXray, ownerShare1, communityShare1] = await Promise.all([
      sim("get_stats"),
      sim("audit_solvency", [Address.fromString(VIGIL_DEPLOYMENT.xlmSacAddress).toScVal()]),
      inspectContractTtl(vaultId, "testnet", { name: "VigilVault v2.0", category: "DAG Keeper Vault" }),
      inspectContractTtl(targetId, "testnet", { name: "DAG Root: Router", category: "Protected DAG" }),
      sim("get_sponsor_position", [
        nativeToScVal(1n, { type: "u64" }),
        Address.fromString(VIGIL_DEPLOYMENT.ownerAddress).toScVal(),
      ]),
      sim("get_sponsor_position", [
        nativeToScVal(1n, { type: "u64" }),
        Address.fromString(VIGIL_DEPLOYMENT.sponsorAddress).toScVal(),
      ]),
    ]);

    const policyIds = Array.from({ length: Math.min(Number(stats.policy_count || 5), 10) }, (_, i) => i + 1);
    const policies = await Promise.all(
      policyIds.map(async (id) => {
        const [pol, quote] = await Promise.all([
          sim("get_policy", [nativeToScVal(BigInt(id), { type: "u64" })]),
          sim("quote_bounty", [nativeToScVal(BigInt(id), { type: "u64" })]),
        ]);
        const targets: string[] = Array.isArray(pol.targets)
          ? pol.targets.map((t: unknown) => String(t))
          : [String(pol.target)];
        return {
          id,
          label: String(pol.label),
          target: String(pol.target),
          targets,
          targetCount: targets.length,
          sponsorCount: Number(pol.sponsor_count ?? 1),
          scope: Number(pol.scope),
          extendTo: Number(pol.extend_to),
          minExtension: Number(pol.min_extension),
          maxExtension: Number(pol.max_extension),
          intervalLedgers: Number(pol.interval_ledgers),
          minBountyStroops: String(pol.min_bounty),
          maxBountyStroops: String(pol.max_bounty),
          rampLedgers: Number(pol.ramp_ledgers),
          budgetStroops: String(pol.budget),
          totalPaidStroops: String(pol.total_paid),
          bumpCount: Number(pol.bump_count),
          lastBumpedLedger: Number(pol.last_bumped_ledger),
          nextEligibleLedger: Number(pol.next_eligible_ledger),
          paused: Boolean(pol.paused),
          quote: {
            currentLedger: Number(quote.current_ledger),
            isEligible: Boolean(quote.is_eligible),
            overdueLedgers: Number(quote.overdue_ledgers),
            currentBountyStroops: String(quote.current_bounty),
          },
        };
      })
    );

    return NextResponse.json({
      live: true,
      version: "2.0.0",
      fetchedAt: new Date().toISOString(),
      stats: {
        policyCount: Number(stats.policy_count),
        totalBumpsExecuted: Number(stats.total_bumps_executed),
        totalTargetsExtended: Number(stats.total_targets_extended ?? stats.total_bumps_executed),
        totalBountiesPaidStroops: String(stats.total_bounties_paid_stroops),
        ledgerSequence: Number(stats.ledger_sequence),
      },
      solvency: {
        liveBalanceStroops: String(solvency.live_balance),
        totalAccountedStroops: String(solvency.total_accounted),
        unattributedSurplusStroops: String(solvency.unattributed_surplus),
        isSolvent: Boolean(solvency.is_solvent),
        ledgerSequence: Number(solvency.ledger_sequence),
      },
      policy1Sponsors: [
        {
          role: "Protocol Owner",
          address: VIGIL_DEPLOYMENT.ownerAddress,
          shares: String(ownerShare1.shares),
          totalShares: String(ownerShare1.total_shares),
          redeemableStroops: String(ownerShare1.redeemable_stroops),
        },
        {
          role: "Community Co-Sponsor",
          address: VIGIL_DEPLOYMENT.sponsorAddress,
          shares: String(communityShare1.shares),
          totalShares: String(communityShare1.total_shares),
          redeemableStroops: String(communityShare1.redeemable_stroops),
        },
      ],
      vaultXray,
      targetXray,
      policies,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to fetch VigilVault v2.0 state" },
      { status: 500 }
    );
  }
}
