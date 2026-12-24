"use client";

export function VigilPulseArt({ compact = false }: { compact?: boolean }) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
    >
      <svg
        viewBox="0 0 1600 900"
        fill="none"
        preserveAspectRatio="xMidYMid slice"
        className={`h-full w-full ${compact ? "opacity-70" : "opacity-90"}`}
      >
        <defs>
          <radialGradient id="vigil-champagne" cx="72%" cy="38%" r="48%">
            <stop offset="0%" stopColor="#e7dfd0" stopOpacity="0.22" />
            <stop offset="45%" stopColor="#a89e8c" stopOpacity="0.09" />
            <stop offset="100%" stopColor="#09090b" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="vigil-pulse-stroke" x1="0%" y1="50%" x2="100%" y2="50%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0" />
            <stop offset="28%" stopColor="#e7dfd0" stopOpacity="0.25" />
            <stop offset="60%" stopColor="#ffffff" stopOpacity="0.58" />
            <stop offset="82%" stopColor="#22c55e" stopOpacity="0.48" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Warm architectural champagne light field */}
        <rect width="1600" height="900" fill="url(#vigil-champagne)" />

        {/* Orbital TTL countdown rings */}
        <circle cx="1150" cy="390" r="190" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
        <circle cx="1150" cy="390" r="300" stroke="rgba(231,223,208,0.07)" strokeWidth="1" />
        <circle
          cx="1150"
          cy="390"
          r="420"
          stroke="rgba(255,255,255,0.05)"
          strokeWidth="1"
          strokeDasharray="3 9"
        />
        <circle cx="1150" cy="390" r="560" stroke="rgba(255,255,255,0.035)" strokeWidth="1" />

        {/* Precision archival crosshair */}
        <line x1="1150" y1="0" x2="1150" y2="900" stroke="rgba(255,255,255,0.04)" strokeWidth="1" />
        <line x1="0" y1="390" x2="1600" y2="390" stroke="rgba(255,255,255,0.04)" strokeWidth="1" />

        {/* Heartbeat survival pulse waveform */}
        <path
          d="M -60 470 L 420 470 L 470 470 L 500 412 L 535 538 L 570 365 L 605 510 L 635 470 L 1060 470 L 1105 470 L 1135 422 L 1165 524 L 1195 380 L 1228 498 L 1255 470 L 1660 470"
          stroke="url(#vigil-pulse-stroke)"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}
