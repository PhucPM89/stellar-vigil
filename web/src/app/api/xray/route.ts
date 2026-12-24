import { NextResponse } from "next/server";
import { StrKey } from "@stellar/stellar-sdk";
import { VIGIL_DEPLOYMENT } from "@/lib/deployment";
import { getServer, inspectContractTtl, type StellarNet } from "@/lib/stellar";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const contractId = searchParams.get("contractId")?.trim();
    const network = (searchParams.get("network") === "testnet" ? "testnet" : "mainnet") as StellarNet;

    if (contractId) {
      if (!StrKey.isValidContract(contractId)) {
        return NextResponse.json(
          { error: "Invalid Soroban contract ID (must start with C... and pass StrKey checksum)." },
          { status: 400 }
        );
      }
      const data = await inspectContractTtl(contractId, network);
      return NextResponse.json({ live: true, fetchedAt: new Date().toISOString(), item: data });
    }

    // Default: live Stellar Mainnet watchlist + Testnet VigilTargetDemo
    const mainnetServer = getServer("mainnet");
    const latestMainnet = await mainnetServer.getLatestLedger();

    const items = await Promise.all(
      VIGIL_DEPLOYMENT.mainnetWatchlist.map((w) =>
        inspectContractTtl(
          w.contractId,
          "mainnet",
          { name: w.name, category: w.category },
          latestMainnet
        )
      )
    );

    return NextResponse.json({
      live: true,
      fetchedAt: new Date().toISOString(),
      mainnetLedger: latestMainnet.sequence,
      protocolVersion: latestMainnet.protocolVersion,
      items,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to query Stellar RPC" },
      { status: 500 }
    );
  }
}
