export type WheelSegment = {
  label: string;
  weight: number;
  multiplier: number;
};

export type WheelConfig = {
  segments: WheelSegment[];
};

export function defaultWheelConfig(): WheelConfig {
  return {
    segments: [
      { label: "Warden's Due", weight: 40, multiplier: 0 },
      { label: "Half", weight: 15, multiplier: 0.5 },
      { label: "Even", weight: 20, multiplier: 1 },
      { label: "Three Halves", weight: 12, multiplier: 1.5 },
      { label: "Double", weight: 8, multiplier: 2 },
      { label: "Triple", weight: 4, multiplier: 3 },
      { label: "Quintuple", weight: 1, multiplier: 5 },
      { label: "Crown", weight: 0, multiplier: 10 },
    ],
  };
}

export function wheelOn(cfg: WheelConfig): WheelSegment[] {
  return cfg.segments.filter((s) => s.weight > 0);
}

export function wheelRtp(cfg: WheelConfig): number {
  const on = wheelOn(cfg);
  const total = on.reduce((sum, s) => sum + s.weight, 0);
  if (total <= 0) return 0;
  const ev = on.reduce((sum, s) => sum + s.weight * Math.max(0, s.multiplier), 0);
  return (ev / total) * 100;
}

export function drawWheel(cfg: WheelConfig, f: number): { index: number; segment: WheelSegment } {
  const on = wheelOn(cfg);
  const total = on.reduce((sum, s) => sum + s.weight, 0);
  let target = f * total;
  for (let i = 0; i < on.length; i++) {
    target -= on[i].weight;
    if (target < 0) return { index: i, segment: on[i] };
  }
  const index = on.length - 1;
  return { index, segment: on[index] };
}

/** Re-weights the zero segment so theoretical RTP matches the house target. */
export function tuneWheel(cfg: WheelConfig, targetPct: number): WheelConfig {
  const target = Math.min(120, Math.max(10, targetPct)) / 100;
  const segments = cfg.segments.map((s) => ({ ...s }));
  let zeroIndex = -1;
  for (let i = 0; i < segments.length; i++) {
    if (segments[i].multiplier === 0 && (zeroIndex === -1 || segments[i].weight > segments[zeroIndex].weight)) {
      zeroIndex = i;
    }
  }
  if (zeroIndex === -1) return cfg;
  const others = segments.reduce((sum, s, i) => (i === zeroIndex ? sum : sum + Math.max(0, s.weight)), 0);
  const weighted = segments.reduce(
    (sum, s, i) => (i === zeroIndex ? sum : sum + Math.max(0, s.weight) * Math.max(0, s.multiplier)),
    0,
  );
  if (weighted <= 0) return cfg;
  const needed = Math.round(weighted / target - others);
  segments[zeroIndex].weight = Math.max(0, Math.min(100000, needed));
  return { segments };
}

export function sanitizeWheelConfig(input: unknown): WheelConfig {
  const fallback = defaultWheelConfig();
  if (!input || typeof input !== "object") return fallback;
  const raw = (input as Partial<WheelConfig>).segments;
  if (!Array.isArray(raw) || raw.length < 3) return fallback;
  const segments = raw.slice(0, 12).map((s) => ({
    label: String(s?.label ?? "Segment").slice(0, 24),
    weight: Math.max(0, Math.min(100000, Math.round(Number(s?.weight) || 0))),
    multiplier: Math.max(0, Math.min(1000, Math.round((Number(s?.multiplier) || 0) * 100) / 100)),
  }));
  if (!segments.some((s) => s.weight > 0)) return fallback;
  return { segments };
}
