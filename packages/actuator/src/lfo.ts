// LFO（TouchDesigner の LFO CHOP に合わせたつまみ）: 波形 6 種・Frequency・Amplitude・Offset・Bias・Phase。出力は -1〜1 の波。線ごとの駆動は offset + amp × 波 を 0〜1 に収める。
// LFO (parameters follow TouchDesigner's LFO CHOP): six waveforms, Frequency, Amplitude, Offset, Bias, Phase. A wave is -1..1; a wire's drive is offset + amp × wave, clamped to 0..1.
export const LFO_WAVES = ["sine", "gaussian", "triangle", "ramp", "square", "pulse"] as const;
export type LfoWave = (typeof LFO_WAVES)[number];
const frac = (x: number): number => x - Math.floor(x);
/** One wave sample, -1..1, at `phase` cycles. bias 0..1 (default 0.5): triangle = where the peak sits; gaussian = bell width; square = width of the high part; pulse = width of the short pulse (bias × 25 % of a cycle). sine and ramp ignore it. */
export function lfoWave(wave: LfoWave, phase: number, bias = 0.5): number {
  const p = frac(phase), b = Math.max(0, Math.min(1, bias));
  switch (wave) {
    case "sine": return Math.sin(2 * Math.PI * p);
    case "gaussian": { const s = 0.05 + 0.25 * b, x = (p - 0.5) / s; return 2 * Math.exp(-0.5 * x * x) - 1; }
    case "triangle": { const pk = Math.max(1e-6, Math.min(1 - 1e-6, b)); return p < pk ? -1 + (2 * p) / pk : 1 - (2 * (p - pk)) / (1 - pk); }
    case "ramp": return 2 * p - 1;
    case "square": return p < b ? 1 : -1;
    case "pulse": return p < Math.max(0.01, b * 0.25) ? 1 : -1;
  }
}
export interface LfoParams { wave: number; freq: number; amp: number; offset: number; bias: number; phase: number; wirePhase: [number, number, number, number]; /** per-wire level (default 1 each): the wire's drive is multiplied by it, so 0 keeps a wire off */ wireGain?: [number, number, number, number]; segments: number; play: number }
/** The drive of one unit (segments × [E,N,W,S], 0..1) at time t seconds. With play = 0 the pattern stands still at t = 0. */
export function lfoDrive(t: number, P: LfoParams): Float32Array {
  const segs = Math.max(1, Math.min(3, Math.round(P.segments))), out = new Float32Array(segs * 4), w = LFO_WAVES[Math.max(0, Math.min(5, Math.round(P.wave)))], tt = P.play >= 0.5 ? t : 0;
  for (let s = 0; s < segs; s++) for (let k = 0; k < 4; k++) out[s * 4 + k] = (P.wireGain?.[k] ?? 1) * Math.max(0, Math.min(1, P.offset + P.amp * lfoWave(w, P.freq * tt + P.phase + P.wirePhase[k], P.bias)));
  return out;
}
/** Pattern slots: `sel` 0..3 picks a slot, a value between two slots mixes them (a cross-fade). Slots of different length are padded with 0. */
export function pickPattern(slots: Float32Array[], sel: number): Float32Array {
  const n = Math.max(1, ...slots.map((x) => x.length)), s = Math.max(0, Math.min(slots.length - 1, Number.isFinite(sel) ? sel : 0)), lo = Math.floor(s), hi = Math.min(slots.length - 1, lo + 1), f = s - lo, out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = (slots[lo][i] ?? 0) * (1 - f) + (slots[hi][i] ?? 0) * f;
  return out;
}
