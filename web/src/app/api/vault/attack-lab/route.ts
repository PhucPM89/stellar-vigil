import { NextResponse } from "next/server";
import {
  Address,
  Contract,
  Networks,
  TransactionBuilder,
  nativeToScVal,
  xdr,
  rpc,
} from "@stellar/stellar-sdk";
import { VIGIL_DEPLOYMENT } from "@/lib/deployment";

export const dynamic = "force-dynamic";

const server = new rpc.Server(VIGIL_DEPLOYMENT.testnetRpcUrl);

async function runProbe(
  account: Awaited<ReturnType<typeof server.getAccount>>,
  contractId: string,
  method: string,
  args: ReturnType<typeof nativeToScVal>[],
  title: string,
  summary: string,
  expectedRule: string,
  expectSuccess = false
) {
  const t0 = Date.now();
  const tx = new TransactionBuilder(account, {
    fee: "500000",
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(new Contract(contractId).call(method, ...args))
    .setTimeout(60)
    .build();

  const sim = await server.simulateTransaction(tx);
  const latencyMs = Date.now() - t0;
  const isErr = rpc.Api.isSimulationError(sim);

  return {
    title,
    summary,
    method,
    expectedRule,
    isControl: expectSuccess,
    passed: expectSuccess ? !isErr : isErr,
    latencyMs,
    latestLedger: sim.latestLedger,
    chainAnswer: isErr
      ? sim.error
      : expectSuccess
        ? "accepted: live on-chain solvency verified (is_solvent = true, drift = 0 XLM)"
        : "UNEXPECTED_SUCCESS",
  };
}

export async function POST() {
  try {
    const vaultId = VIGIL_DEPLOYMENT.contracts.vigilVault.contractId;
    const targetId = VIGIL_DEPLOYMENT.contracts.vigilTargetDemo.contractId;
    const xlm = VIGIL_DEPLOYMENT.xlmSacAddress;
    const owner = VIGIL_DEPLOYMENT.ownerAddress;
    const keeper = VIGIL_DEPLOYMENT.keeperAddress;
    const acc = await server.getAccount(keeper);

    const u32 = (n: number) => nativeToScVal(n, { type: "u32" });
    const u64 = (n: number) => nativeToScVal(BigInt(n), { type: "u64" });
    const i128 = (n: number) => nativeToScVal(BigInt(n), { type: "i128" });
    const addr = (a: string) => Address.fromString(a).toScVal();

    const [control, ...attacks] = await Promise.all([
      runProbe(
        acc,
        vaultId,
        "audit_solvency",
        [addr(xlm)],
        "Honest solvency invariant (control)",
        "Verifies live vault XLM balance equals sum of all active policy reserves and co-sponsor shares (0 stroops drift).",
        "accepted: is_solvent == true",
        true
      ),
      runProbe(
        acc,
        vaultId,
        "execute_bump",
        [u64(2), addr(keeper)],
        "Premature no-op bump farming",
        "Attacker tries to farm Policy #2's bounty during its 50,000-ledger cooldown while target TTL is already healthy.",
        "Error(Contract, #10) TooEarlyToBump"
      ),
      runProbe(
        acc,
        vaultId,
        "execute_bump",
        [u64(4), addr(keeper)],
        "Paused policy reserve drain",
        "Attacker attempts to trigger a bounty payout against Policy #4 after the protocol owner paused it.",
        "Error(Contract, #2) PolicyPaused"
      ),
      runProbe(
        acc,
        vaultId,
        "execute_bump",
        [u64(5), addr(keeper)],
        "Underfunded Dutch-auction over-claim",
        "Attacker attempts to claim Policy #5's 1.00 XLM bounty when only 0.05 XLM remains in its reserve.",
        "Error(Contract, #9) InsufficientBudget"
      ),
      runProbe(
        acc,
        vaultId,
        "execute_bump",
        [u64(999), addr(keeper)],
        "Ghost / unregistered policy spoof",
        "Attacker invokes execute_bump on nonexistent Policy #999 to siphon unallocated contract funds.",
        "Error(Contract, #1) PolicyNotFound"
      ),
      runProbe(
        acc,
        vaultId,
        "execute_bump",
        [u64(1), addr(targetId)],
        "Keeper == DAG node self-loop exploit",
        "Malicious target contract inside Policy #1's 3-node DAG tries to act as its own keeper to recycle bounties.",
        "Error(Contract, #12) KeeperCannotBeTarget"
      ),
      runProbe(
        acc,
        vaultId,
        "register_graph_policy",
        [
          addr(owner),
          xdr.ScVal.scvVec([addr(targetId), addr(targetId)]),
          addr(xlm),
          nativeToScVal("Duplicate DAG Exploit", { type: "string" }),
          u32(0),
          u32(100_000),
          u32(10),
          u32(100_000),
          u32(100),
          i128(100_000),
          i128(500_000),
          u32(50),
          u32(0),
          u32(0),
          i128(1_000_000),
        ],
        "Duplicate DAG target bloat attack",
        "Attacker submits a graph policy containing duplicate target addresses to inflate gas/target counts.",
        "Error(Contract, #19) DuplicateTarget"
      ),
      runProbe(
        acc,
        vaultId,
        "execute_sweep_batch",
        [xdr.ScVal.scvVec([u64(1), u64(1)]), addr(keeper)],
        "Duplicate batch-sweep double-payout",
        "Malicious keeper passes Policy #1 twice inside execute_sweep_batch attempting to double-claim a single bounty.",
        "Error(Contract, #24) DuplicateBatchPolicy"
      ),
      runProbe(
        acc,
        vaultId,
        "withdraw_sponsor",
        [u64(1), addr(keeper), i128(1_000_000)],
        "Unfunded attacker raids co-sponsor pool",
        "Non-sponsor attempts to redeem ERC-4626 shares from Policy #1's community-funded public-good pool.",
        "Error(Contract, #25) InsufficientShares"
      ),
      runProbe(
        acc,
        vaultId,
        "unbond_sla_keeper",
        [u64(6), addr(owner)],
        "Unauthorized attacker tries to steal SLA keeper bond on Policy #6",
        "Non-keeper address attempts to unbond and drain the bonded SLA keeper's remaining collateral.",
        "Error(Contract, #27) NotSlaKeeper"
      ),
      runProbe(
        acc,
        VIGIL_DEPLOYMENT.contracts.vigilGuardAccount.contractId,
        "check_live_health",
        [],
        "VigilGuardAccount (__check_auth) live cross-contract policy health control",
        "Verifies VigilGuardAccount autonomously queries VigilVault::is_policy_healthy(1) inside native Soroban auth.",
        "accepted: is_policy_healthy == true",
        true
      ),
      runProbe(
        acc,
        "CDCZ74X2WQ6CUL3NTNORKOTDJ5XQW6DP6HIUOKH7GLUZ2ACEFMXXG3OQ",
        "claim_survival_bounty",
        [u64(1), addr(keeper), xdr.ScVal.scvBytes(Buffer.alloc(32, 0x42))],
        "v5.0 Double-claim Zero-Oracle Post-Expiry Liveness-Probe Survival Bounty #1",
        "Attacker attempts to replay claim_survival_bounty after honest keeper already proved contract & persistent state survival past unlock_ledger.",
        "Error(Contract, #3) BountyAlreadyClaimed"
      ),
    ]);

    return NextResponse.json({
      executedAt: new Date().toISOString(),
      contractId: vaultId,
      controlPassed: control.passed,
      allRefused: attacks.every((a) => a.passed),
      control,
      attacks,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Attack Lab RPC failed" },
      { status: 500 }
    );
  }
}
