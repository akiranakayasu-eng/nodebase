// Pure part of the rod-field view (no three.js): where each short cylinder of each bent rod goes. App-neutral: a rod is a base point, a growth direction, a bend, and a number of segments.
// 描画の純粋な部分（three なし）: 曲がる棒を短い円柱の連なりにして、各円柱の位置・向き・大きさを決める。アプリ名なし。
import type { SelectionBounds } from "@nodebase/ui-model";

export interface RodItem {
  /** where the rod starts (world units, e.g. mm) */
  base: readonly [number, number, number];
  /** which way it grows (need not be unit length); default up (+Y) */
  dir?: readonly [number, number, number];
  /** total bend in degrees (the tip is turned this much from `dir`) */
  bendDeg: number;
  /** the direction of the bend, degrees around `dir` (0 = towards the first perpendicular); default 0 */
  bendAzDeg?: number;
  /** how many short cylinders approximate the rod (>= 1); default 8 */
  segments?: number;
}
export interface RodSize { /** the length of every rod (world units) */ length: number; /** the diameter of every rod */ diameter: number }
const D2R = Math.PI / 180, SEG_DEFAULT = 8;
type V = [number, number, number];
const norm = (v: readonly number[]): V => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a: readonly number[], b: readonly number[]): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const segCount = (r: RodItem): number => Math.max(1, Math.round(r.segments ?? SEG_DEFAULT));

/** How many cylinders the rods need in all (the instance count). */
export function rodInstanceCount(rods: readonly RodItem[]): number { let n = 0; for (const r of rods) n += segCount(r); return n; }

/** The frame of a rod: its direction `d`, the direction it bends towards `side`, and the bend plane's normal `nrm`. */
function frame(r: RodItem): { d: V; side: V; nrm: V } {
  const d = norm(r.dir ?? [0, 1, 0]), ref: V = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const p1 = norm(cross(ref, d)), p2 = cross(d, p1), a = (r.bendAzDeg ?? 0) * D2R;
  const side: V = [p1[0] * Math.cos(a) + p2[0] * Math.sin(a), p1[1] * Math.cos(a) + p2[1] * Math.sin(a), p1[2] * Math.cos(a) + p2[2] * Math.sin(a)];
  return { d, side, nrm: cross(d, side) };
}
/** The points along a rod, base to tip, one per segment boundary (n + 1 points): a circular-arc-like chain whose heading turns evenly by `bendDeg` over the rod. */
export function rodPoints(r: RodItem, size: RodSize): V[] {
  const n = segCount(r), { d, side } = frame(r), len = size.length / n, out: V[] = [[r.base[0], r.base[1], r.base[2]]]; let p: V = [r.base[0], r.base[1], r.base[2]];
  for (let k = 0; k < n; k++) { const th = (r.bendDeg * D2R * (k + 0.5)) / n, c = Math.cos(th), s = Math.sin(th); p = [p[0] + (d[0] * c + side[0] * s) * len, p[1] + (d[1] * c + side[1] * s) * len, p[2] + (d[2] * c + side[2] * s) * len]; out.push(p); }
  return out;
}
/** Column-major 4x4 matrices (16 floats per cylinder) for a unit cylinder along +Y (height 1, diameter 1) so that one InstancedMesh draws every rod. Each cylinder is a little longer than its segment so bends leave no gap. */
export function rodMatrices(rods: readonly RodItem[], size: RodSize, out?: Float32Array): Float32Array {
  const total = rodInstanceCount(rods), m = out && out.length >= total * 16 ? out : new Float32Array(total * 16); let i = 0;
  for (const r of rods) {
    const n = segCount(r), { d, side, nrm } = frame(r), len = size.length / n; let px = r.base[0], py = r.base[1], pz = r.base[2];
    for (let k = 0; k < n; k++) {
      const th = (r.bendDeg * D2R * (k + 0.5)) / n, c = Math.cos(th), s = Math.sin(th);
      const y: V = [d[0] * c + side[0] * s, d[1] * c + side[1] * s, d[2] * c + side[2] * s], x = nrm, z = cross(x, y), L = len * 1.04, w = size.diameter, o = i * 16;
      m[o] = x[0] * w; m[o + 1] = x[1] * w; m[o + 2] = x[2] * w; m[o + 3] = 0;
      m[o + 4] = y[0] * L; m[o + 5] = y[1] * L; m[o + 6] = y[2] * L; m[o + 7] = 0;
      m[o + 8] = z[0] * w; m[o + 9] = z[1] * w; m[o + 10] = z[2] * w; m[o + 11] = 0;
      m[o + 12] = px + y[0] * len / 2; m[o + 13] = py + y[1] * len / 2; m[o + 14] = pz + y[2] * len / 2; m[o + 15] = 1;
      px += y[0] * len; py += y[1] * len; pz += y[2] * len; i++;
    }
  }
  return m;
}
/** The bounds of the field for Fit: a sphere and the points the rods really fill (bases, tips and middles), so Fit can tighten to the view direction. */
export function rodBounds(rods: readonly RodItem[], size: RodSize): SelectionBounds | null {
  if (rods.length === 0) return null; const pts: V[] = []; let lo: V = [Infinity, Infinity, Infinity], hi: V = [-Infinity, -Infinity, -Infinity];
  const pad = size.diameter / 2;
  for (const r of rods) { const ps = rodPoints(r, size), pick = [ps[0], ps[Math.floor(ps.length / 2)], ps[ps.length - 1]]; for (const p of pick) { pts.push(p); for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p[a] - pad); hi[a] = Math.max(hi[a], p[a] + pad); } } }
  const center: V = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
  let radius = 0; for (const p of pts) radius = Math.max(radius, Math.hypot(p[0] - center[0], p[1] - center[1], p[2] - center[2]) + pad);
  return { center, radius, points: pts };
}
