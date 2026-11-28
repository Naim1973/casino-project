type IconProps = { id: string; className?: string };

const accents: Record<string, string> = {
  coin: "#EBC65C",
  crown: "#F0CF74",
  raven: "#8B90A0",
  orb: "#2FB5A5",
  sword: "#B85C63",
  shield: "#7FAFC0",
  goblet: "#D4A02A",
  scroll: "#C9B98F",
};

/** Hand-drawn war-room icon set used by the reels and paytable. */
export function GameIcon({ id, className = "" }: IconProps) {
  const accent = accents[id] ?? "#D4A02A";
  const common = {
    viewBox: "0 0 48 48",
    className,
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };

  switch (id) {
    case "crown":
      return (
        <svg {...common} style={{ color: accent }}>
          <path d="M10 34h28l3-17-9 6-5-11-5 11-9-6 3 17Z" />
          <path d="M13 39h22" />
          <circle cx="24" cy="27" r="1.6" fill={accent} stroke="none" />
        </svg>
      );
    case "coin":
      return (
        <svg {...common} style={{ color: accent }}>
          <circle cx="24" cy="24" r="14" />
          <circle cx="24" cy="24" r="9" opacity="0.6" />
          <path d="M24 17v14M20.5 20.5h5a2.6 2.6 0 0 1 0 5.2h-4a2.6 2.6 0 0 0 0 5.2h5.5" />
        </svg>
      );
    case "sword":
      return (
        <svg {...common} style={{ color: accent }}>
          <path d="M34 10 22 22l4 4L38 14V10h-4Z" />
          <path d="m20 24-8 8 4 4 8-8" />
          <path d="m14 18 16 16" opacity="0.7" />
          <path d="m11 37 3-3" />
        </svg>
      );
    case "shield":
      return (
        <svg {...common} style={{ color: accent }}>
          <path d="M24 9 10 14v10c0 8 6 13 14 16 8-3 14-8 14-16V14L24 9Z" />
          <path d="M24 18v13M18 24h12" opacity="0.75" />
        </svg>
      );
    case "orb":
      return (
        <svg {...common} style={{ color: accent }}>
          <circle cx="24" cy="24" r="13" />
          <path d="M13 20c6 4 16 4 22 0M17 34c2-5 2-15 0-20M31 34c-2-5-2-15 0-20" opacity="0.65" />
        </svg>
      );
    case "raven":
      return (
        <svg {...common} style={{ color: accent }}>
          <path d="M13 20c5-2 10-1 12 3 2-6 8-8 12-5l4-3-2 6 3 3-6 1c-1 8-7 13-15 13l-3 4-2-6-4-3 5-3c-3-2-4-5-4-10Z" />
          <circle cx="35" cy="19" r="1.1" fill={accent} stroke="none" />
        </svg>
      );
    case "goblet":
      return (
        <svg {...common} style={{ color: accent }}>
          <path d="M15 11h18l-2 12a7 7 0 0 1-14 0L15 11Z" />
          <path d="M24 30v7M18 40h12" />
          <path d="M17 16h14" opacity="0.6" />
        </svg>
      );
    case "scroll":
      return (
        <svg {...common} style={{ color: accent }}>
          <path d="M14 12h20v24a4 4 0 0 0 4 4H16a4 4 0 0 1-4-4V16a4 4 0 0 1 2-4Z" />
          <path d="M19 19h11M19 25h11M19 31h7" opacity="0.7" />
        </svg>
      );
    default:
      return (
        <svg {...common} style={{ color: accent }}>
          <circle cx="24" cy="24" r="10" />
        </svg>
      );
  }
}

export function CrownMark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} fill="none" aria-hidden>
      <path
        d="M8 34h32l4-20-11 7-6-13-6 13-11-7 4 20Z"
        stroke="#D4A02A"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path d="M11 40h26" stroke="#8C6A1E" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}
