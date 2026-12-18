import type { SynthDef } from "./schema";

/** The value of a synthetic input at time `t` (seconds), the same every run: beat -> a pulse 0..1 that peaks on each beat (1 on the beat, falling to 0 before the next); curve -> [x = time, y = value] linearly interpolated; path -> the [x, y] position along the points. */
export function synthValue(def: SynthDef, t: number): number | [number, number] {
  if (def.synth === "beat") { const period = 60 / def.bpm; const ph = ((t % period) + period) % period / period; if (def.beats && t >= def.beats * period) return 0; return Math.max(0, 1 - ph * 4); }
  const pts = def.points; const t0 = pts[0][0], t1 = pts[pts.length - 1][0];
  if (def.synth === "curve") { const tt = def.loop && t1 > t0 ? t0 + (((t - t0) % (t1 - t0)) + (t1 - t0)) % (t1 - t0) : t; return lerp(pts, tt)[1]; }
  const n = pts.length, period = def.period ?? 4; const u = def.loop ? ((t / period) % 1 + 1) % 1 : Math.min(1, Math.max(0, t / period));
  const f = u * (def.loop ? n : n - 1), i = Math.min(Math.floor(f), def.loop ? n - 1 : n - 2), a = pts[i], b = pts[(i + 1) % n], k = f - i;
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
}
function lerp(pts: [number, number][], x: number): [number, number] {
  if (x <= pts[0][0]) return pts[0]; const last = pts[pts.length - 1]; if (x >= last[0]) return last;
  for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; if (x <= b[0]) { const k = b[0] === a[0] ? 0 : (x - a[0]) / (b[0] - a[0]); return [x, a[1] + (b[1] - a[1]) * k]; } }
  return last;
}
