export const GOLD = "gold";

export function fmt(n: number | string | bigint | null | undefined): string {
  const v = Number(n ?? 0);
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(v);
}

export function signed(n: number): string {
  const v = Number(n);
  return `${v > 0 ? "+" : ""}${fmt(v)}`;
}

export function pct(n: number, digits = 1): string {
  return `${Number(n).toFixed(digits)}%`;
}

export function shortDate(v: Date | string): string {
  const d = typeof v === "string" ? new Date(v) : v;
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function timeAgo(v: Date | string): string {
  const d = typeof v === "string" ? new Date(v) : v;
  const diff = Date.now() - d.getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export function trimUsername(name: string): string {
  return name.length > 18 ? `${name.slice(0, 16)}…` : name;
}
