import { NextResponse } from "next/server";
import {
  Account,
  Networks,
  Operation,
  StrKey,
  TransactionBuilder,
  xdr,
  rpc,
} from "@stellar/stellar-sdk";
import { getServer, inspectContractTtl, type StellarNet } from "@/lib/stellar";

export const dynamic = "force-dynamic";

const PLACEHOLDER_SOURCE = "GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN7";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const contractId = String(body.contractId || "").trim();
    const network = (body.network === "testnet" ? "testnet" : "mainnet") as StellarNet;
    const mode = body.mode === "restore" ? "restore" : "extend";
    const extendTo = Math.max(5000, Math.min(3_000_000, Number(body.extendTo) || 500_000));
    const customFootprintsB64: string[] | null = Array.isArray(body.footprintsB64)
      ? body.footprintsB64.filter((s: unknown): s is string => typeof s === "string" && s.length > 0).slice(0, 32)
      : null;

    let keys: xdr.LedgerKey[] = [];
    let xray = null;
    let footprintSummary: string[] = [];

    if (customFootprintsB64 && customFootprintsB64.length > 0) {
      keys = customFootprintsB64.map((b64) => xdr.LedgerKey.fromXDR(b64, "base64"));
      footprintSummary = [
        `${keys.length} batched LedgerKey ${keys.length === 1 ? "entry" : "entries"} (${mode === "restore" ? "RestoreFootprint" : "ExtendFootprintTtl"})`,
      ];
    } else {
      if (!StrKey.isValidContract(contractId)) {
        return NextResponse.json({ error: "Invalid Soroban C... contract ID." }, { status: 400 });
      }
      xray = await inspectContractTtl(contractId, network);
      keys = [xdr.LedgerKey.fromXDR(xray.instanceFootprintB64, "base64")];
      if (xray.codeFootprintB64) {
        keys.push(xdr.LedgerKey.fromXDR(xray.codeFootprintB64, "base64"));
      }
      footprintSummary = xray.codeFootprintB64
        ? ["ContractInstance (persistent)", "ContractCode (WASM bytecode)"]
        : ["ContractInstance (StellarAsset SAC)"];
    }

    const passphrase = network === "mainnet" ? Networks.PUBLIC : Networks.TESTNET;
    const sorobanData = new xdr.SorobanTransactionData({
      ext: xdr.SorobanTransactionDataExt.v0(),
      resources: new xdr.SorobanResources({
        footprint: new xdr.LedgerFootprint({
          readOnly: mode === "extend" ? keys : [],
          readWrite: mode === "restore" ? keys : [],
        }),
        instructions: 0,
        diskReadBytes: 0,
        writeBytes: 0,
      }),
      resourceFee: xdr.Int64.fromString("0"),
    });

    const dummyAccount = new Account(PLACEHOLDER_SOURCE, "0");
    const op =
      mode === "restore"
        ? Operation.restoreFootprint({})
        : Operation.extendFootprintTtl({ extendTo });

    const tx = new TransactionBuilder(dummyAccount, {
      fee: "100000",
      networkPassphrase: passphrase,
    })
      .addOperation(op)
      .setSorobanData(sorobanData)
      .setTimeout(300)
      .build();

    const server = getServer(network);
    const sim = await server.simulateTransaction(tx);

    let simulatedResourceFeeStroops: string | null = null;
    let simulatedXdr = tx.toXDR();
    let simulationStatus = "SIMULATED";
    let simulationNote = "";

    if (rpc.Api.isSimulationSuccess(sim)) {
      simulatedResourceFeeStroops = sim.minResourceFee ?? "0";
      try {
        simulatedXdr = rpc.assembleTransaction(tx, sim).build().toXDR();
      } catch {
        // Keep unsigned template XDR
      }
      simulationNote =
        mode === "restore"
          ? "Simulated live on Stellar RPC — RestoreFootprint envelope ready for archived entry resurrection."
          : `Simulated live on Stellar RPC — extends ${keys.length} ledger ${keys.length === 1 ? "entry" : "entries"} up to +${extendTo.toLocaleString("en-US")} ledgers.`;
    } else {
      simulationStatus = "TEMPLATE_ONLY";
      simulationNote = sim.error || "Unsigned footprint envelope built.";
    }

    const cliCmd = customFootprintsB64
      ? `stellar tx simulate --network ${network} --source-account <YOUR_KEY> <<< "<UNSIGNED_XDR>"`
      : mode === "restore"
        ? `stellar contract restore --id ${contractId} --network ${network} --source-account <YOUR_KEY>`
        : `stellar contract extend --id ${contractId} --ledgers-to-extend ${extendTo} --network ${network} --source-account <YOUR_KEY>`;

    return NextResponse.json({
      mode,
      network,
      contractId: contractId || "BATCHED_DAG_FOOTPRINT",
      footprintCount: keys.length,
      footprintSummary,
      extendTo: mode === "extend" ? extendTo : null,
      simulatedResourceFeeStroops,
      simulationStatus,
      simulationNote,
      unsignedEnvelopeXdr: simulatedXdr,
      cliCmd,
      xray,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to build footprint XDR" },
      { status: 500 }
    );
  }
}
