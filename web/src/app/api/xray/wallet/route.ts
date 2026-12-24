import { NextResponse } from "next/server";
import { StrKey } from "@stellar/stellar-sdk";
import { inspectWalletPositions } from "@/lib/dag";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const address = (searchParams.get("address") ?? "").trim().toUpperCase();

    if (!address || (!StrKey.isValidEd25519PublicKey(address) && !StrKey.isValidContract(address))) {
      return NextResponse.json(
        { error: "Provide a valid Stellar Mainnet G... wallet or C... vault address." },
        { status: 400 }
      );
    }

    const data = await inspectWalletPositions(address);
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Wallet persistent TTL scan failed" },
      { status: 500 }
    );
  }
}
