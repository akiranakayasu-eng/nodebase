export type DimmerCurve = "linear" | "square" | { measured: Array<[number, number]> /* [dmx 0..1, relative or absolute output] */ };
/** Output fraction 0..1 for a DMX level 0..1. Measured tables (GDTF) are interpolated linearly and normalised to the last point. */
export function dimmer(level: number, curve: DimmerCurve = "linear"): number {
  const x = Math.min(1, Math.max(0, level));
  if (curve === "linear") return x; if (curve === "square") return x * x;
  const t = curve.measured; if (t.length < 2) return x;
  const top = t[t.length - 1][1] || 1; if (x <= t[0][0]) return t[0][1] / top;
  for (let i = 1; i < t.length; i++) if (x <= t[i][0]) { const k = (x - t[i - 1][0]) / (t[i][0] - t[i - 1][0] || 1); return (t[i - 1][1] + (t[i][1] - t[i - 1][1]) * k) / top; }
  return 1;
}
