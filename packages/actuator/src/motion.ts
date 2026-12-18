// 単体ユニットの動きのデザイン（1・2・3 関節）。トラック（キーフレーム＋上限）と、動きの型（曲げて戻す・円・波が伝わる・しなり）。
// Motion design for one unit (1/2/3 segments): tracks (keyframes + a cap) and motion kinds. Output is the drive of the 4 wires (E,N,W,S) of each segment.

export interface Track { keys: ReadonlyArray<readonly [number, number]>; /** loop length in seconds (0 = play once and hold the last value) */ loopS?: number; /** the value never exceeds this (a cap, like a torque limit) */ maxValue?: number }

/** Value of a track at time t: linear between keys, held outside, looped when loopS > 0, never above maxValue. */
export function sampleTrack(tr: Track, t: number): number {
  const k = tr.keys; if (!k.length) return 0;
  let tt = tr.loopS && tr.loopS > 0 ? ((t % tr.loopS) + tr.loopS) % tr.loopS : t;
  let v: number;
  if (tt <= k[0][0]) v = k[0][1]; else if (tt >= k[k.length - 1][0]) v = k[k.length - 1][1];
  else { let i = 0; while (k[i + 1][0] < tt) i++; const [t0, v0] = k[i], [t1, v1] = k[i + 1]; v = t1 === t0 ? v1 : v0 + ((v1 - v0) * (tt - t0)) / (t1 - t0); }
  return Math.max(0, Math.min(tr.maxValue ?? 1, v));
}
/** "0:0, 1:1, 2:1, 3:0" -> keys. Bad pieces are skipped; keys are sorted by time. */
export function parseKeys(s: string): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (const part of String(s ?? "").split(",")) { const m = part.trim().match(/^(-?[\d.]+)\s*:\s*(-?[\d.]+)$/); if (m && Number.isFinite(+m[1]) && Number.isFinite(+m[2])) out.push([+m[1], +m[2]]); }
  return out.sort((a, b) => a[0] - b[0]);
}

export type MotionKind = "bend" | "circle" | "travel" | "whip";
export const motionKinds: MotionKind[] = ["bend", "circle", "travel", "whip"];
export interface MotionParams { kind: MotionKind; periodS: number; angleDeg: number; amount: number; segments: number; /** delay between neighbouring segments (s) for travel / whip */ lagS: number }

const dirDrive = (angleRad: number, mag: number, out: Float32Array, o: number) => {
  const c = Math.cos(angleRad), s = Math.sin(angleRad);
  out[o] = Math.max(0, c) * mag; out[o + 1] = Math.max(0, s) * mag; out[o + 2] = Math.max(0, -c) * mag; out[o + 3] = Math.max(0, -s) * mag;
};
const smooth = (x: number) => { const y = Math.max(0, Math.min(1, x)); return y * y * (3 - 2 * y); };

/** The 4-wire drive of every segment (segments*4 values) at time t. A wire is never on for more than about half the period, so the 3 s PIC limit is kept when periodS <= 6. */
export function motionDrive(t: number, p: MotionParams): Float32Array {
  const seg = Math.max(1, Math.round(p.segments)), out = new Float32Array(seg * 4), th = (p.angleDeg * Math.PI) / 180, T = Math.max(0.2, p.periodS);
  for (let s = 0; s < seg; s++) {
    const ts = t - s * p.lagS, ph = (((ts / T) % 1) + 1) % 1; // 0..1 inside the period
    if (p.kind === "bend") dirDrive(th, ph < 0.5 ? smooth(ph / 0.15) * smooth((0.5 - ph) / 0.15) * p.amount : 0, out, s * 4); // bend for half the period, release for the other half
    else if (p.kind === "circle") dirDrive(th + 2 * Math.PI * ph, p.amount, out, s * 4); // the tip goes round once per period
    else if (p.kind === "travel") dirDrive(th + 2 * Math.PI * ph, p.amount, out, s * 4); // same circle, each segment later: the wave runs along the tentacle
    else dirDrive(th + (Math.floor(ts / T) % 2 ? Math.PI : 0), (ph < 0.5 ? Math.sin(ph * 2 * Math.PI) : 0) * p.amount, out, s * 4); // whip: a short flick, the direction flips each period
  }
  return out;
}
