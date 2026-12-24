import { NextResponse } from "next/server";
import { StrKey } from "@stellar/stellar-sdk";
import { inspectContractTtl, type StellarNet } from "@/lib/stellar";
import { inspectContractDag } from "@/lib/dag";

export const dynamic = "force-dynamic";

function renderSvgBadge(label: string, value: string, colorHex: string): string {
  const esc = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const l = esc(label);
  const v = esc(value);
  const lw = Math.max(76, l.length * 7 + 16);
  const vw = Math.max(88, v.length * 7 + 18);
  const tw = lw + vw;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${tw}" height="22" role="img" aria-label="${l}: ${v}">
  <linearGradient id="s" x2="0" y2="100%">
    <stop offset="0" stop-color="#fff" stop-opacity=".08"/>
    <stop offset="1" stop-opacity=".14"/>
  </linearGradient>
  <clipPath id="r"><rect width="${tw}" height="22" rx="4" fill="#fff"/></clipPath>
  <g clip-path="url(#r)">
    <rect width="${lw}" height="22" fill="#09090b"/>
    <rect x="${lw}" width="${vw}" height="22" fill="${colorHex}"/>
    <rect width="${tw}" height="22" fill="url(#s)"/>
  </g>
  <g fill="#fff" text-anchor="middle" font-family="ui-monospace,SFMono-Regular,Menlo,Consolas,monospace" font-size="11" font-weight="600">
    <text x="${lw / 2}" y="15">${l}</text>
    <text x="${lw + vw / 2}" y="15">${v}</text>
  </g>
</svg>`;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ contractId: string }> }
) {
  const { contractId } = await context.params;
  const { searchParams } = new URL(request.url);
  const network = (searchParams.get("network") === "testnet" ? "testnet" : "mainnet") as StellarNet;
  const graphMode = searchParams.get("graph") === "1";

  if (!contractId || !StrKey.isValidContract(contractId)) {
    const svg = renderSvgBadge("vigil ttl", "invalid contract", "#64748b");
    return new NextResponse(svg, {
      status: 400,
      headers: {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  }

  try {
    if (graphMode) {
      const dag = await inspectContractDag(contractId, network, 2, 16);
      const label = "vigil dag ttl";
      let value = `${dag.graphSurvivalDays}d (${dag.totalNodesScanned} nodes)`;
      let color = "#10b981";
      if (dag.contagionSeverity === "DEAD_DEPENDENCY") {
        value = `0d contagion (${dag.weakestLink.role})`;
        color = "#e11d48";
      } else if (dag.contagionSeverity === "CRITICAL") {
        value = `${dag.graphSurvivalDays}d bottleneck (${dag.weakestLink.role})`;
        color = "#e11d48";
      } else if (dag.contagionSeverity === "WARNING") {
        value = `${dag.graphSurvivalDays}d warning (${dag.weakestLink.role})`;
        color = "#d97706";
      }
      const svg = renderSvgBadge(label, value, color);
      return new NextResponse(svg, {
        status: 200,
        headers: {
          "Content-Type": "image/svg+xml; charset=utf-8",
          "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
        },
      });
    }

    const xray = await inspectContractTtl(contractId, network);
    const label = network === "mainnet" ? "soroban ttl" : "testnet ttl";
    let value = `${xray.effectiveDaysLeft}d ${xray.status.toLowerCase()}`;
    let color = "#10b981"; // emerald alive

    if (xray.status === "ARCHIVED") {
      value = "archived · restore";
      color = "#e11d48"; // rose
    } else if (xray.status === "CRITICAL") {
      color = "#e11d48";
    } else if (xray.status === "EXPIRING") {
      color = "#d97706"; // amber
    }

    const svg = renderSvgBadge(label, value, color);
    return new NextResponse(svg, {
      status: 200,
      headers: {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
      },
    });
  } catch {
    const svg = renderSvgBadge("vigil ttl", "rpc unavailable", "#64748b");
    return new NextResponse(svg, {
      status: 503,
      headers: {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  }
}
