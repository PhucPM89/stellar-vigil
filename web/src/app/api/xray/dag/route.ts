import { NextResponse } from "next/server";
import { StrKey } from "@stellar/stellar-sdk";
import { inspectContractDag } from "@/lib/dag";
import type { StellarNet } from "@/lib/stellar";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const contractId = (searchParams.get("contractId") ?? "").trim().toUpperCase();
    const network = (searchParams.get("network") === "testnet" ? "testnet" : "mainnet") as StellarNet;

    if (!contractId || !StrKey.isValidContract(contractId)) {
      return NextResponse.json(
        { error: "Provide a valid Soroban C... contract address." },
        { status: 400 }
      );
    }

    const dag = await inspectContractDag(contractId, network, 2, 18);
    return NextResponse.json(dag);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "DAG contagion scan failed" },
      { status: 500 }
    );
  }
}
