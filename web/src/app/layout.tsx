import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://stellar-vigil.vercel.app"),
  title: "Vigil — Contracts expire. Yours won't.",
  description:
    "Live Stellar Mainnet State Archival X-Ray, Protocol 30 V2 Reverse-Dutch-Auction Keep-Alive Vault, and 1-Click RestoreFootprint XDR Resurrector.",
  openGraph: {
    title: "Vigil — Contracts expire. Yours won't.",
    description:
      "Inspect any Stellar Mainnet Soroban contract's Instance & WASM Code TTL live, automate Protocol 30 keep-alive auctions, and build RestoreFootprint XDRs in one click.",
    images: [{ url: "/og-poster.jpg", width: 1408, height: 768, alt: "Vigil Keynote Poster" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Vigil — Contracts expire. Yours won't.",
    images: ["/og-poster.jpg"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@400;500;600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-[#09090b] text-[#09090b] antialiased selection:bg-amber-200/25 selection:text-white">
        {children}
      </body>
    </html>
  );
}
