export type XY = readonly [number, number];
export type RGB = readonly [number, number, number];
export interface Emitter { xy: XY; /** relative luminous output at full (e.g. lumens or cd) */ full: number }
export type Gamut = "srgb" | "p3";

export const xyToXYZ = (xy: XY, Y = 1): RGB => [(Y * xy[0]) / xy[1], Y, (Y * (1 - xy[0] - xy[1])) / xy[1]];
/** Additive mix: each emitter at level 0..1 (already through its dimmer curve). Returns XYZ with Y in the unit of Emitter.full. */
export function mixEmitters(emitters: Emitter[], levels: number[]): RGB {
  let X = 0, Y = 0, Z = 0;
  emitters.forEach((e, i) => { const [x, y, z] = xyToXYZ(e.xy, e.full * (levels[i] ?? 0)); X += x; Y += y; Z += z; });
  return [X, Y, Z];
}
const M_SRGB = [[3.2406, -1.5372, -0.4986], [-0.9689, 1.8758, 0.0415], [0.0557, -0.204, 1.057]];
const M_P3 = [[2.4934969, -0.9313836, -0.4027108], [-0.8294890, 1.7626641, 0.0236247], [0.0358458, -0.0761724, 0.9568845]];
/** Linear RGB (not clipped) for XYZ (D65 white). */
export function xyzToLinear(xyz: RGB, gamut: Gamut = "srgb"): RGB {
  const m = gamut === "p3" ? M_P3 : M_SRGB;
  return [0, 1, 2].map((r) => m[r][0] * xyz[0] + m[r][1] * xyz[1] + m[r][2] * xyz[2]) as unknown as RGB;
}
export const encodeSrgb = (v: number): number => { const x = Math.min(1, Math.max(0, v)); return x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055; };
/** Correlated colour temperature (K, 1667..25000) to CIE xy on the Planckian locus (Kim et al. cubic spline). */
export function cctToXY(kelvin: number): XY {
  const T = Math.min(25000, Math.max(1667, kelvin)), t = 1e3 / T, t2 = t * t, t3 = t2 * t;
  const x = T <= 4000 ? -0.2661239 * t3 - 0.234358 * t2 + 0.8776956 * t + 0.17991 : -3.0258469 * t3 + 2.1070379 * t2 + 0.2226347 * t + 0.24039;
  const x2 = x * x, x3 = x2 * x;
  const y = T <= 2222 ? -1.1063814 * x3 - 1.3481102 * x2 + 2.18555832 * x - 0.20219683 : T <= 4000 ? -0.9549476 * x3 - 1.37418593 * x2 + 2.09137015 * x - 0.16748867 : 3.081758 * x3 - 5.8733867 * x2 + 3.75112997 * x - 0.37001483;
  return [x, y];
}
/** DMX-ish emitter mix to display colour: linear RGB scaled by `exposure` (1 = Y of 1 maps to white), clipped by scaling to keep hue. */
export function toDisplay(xyz: RGB, exposure = 1, gamut: Gamut = "srgb"): { linear: RGB; encoded: RGB } {
  const l = xyzToLinear([xyz[0] * exposure, xyz[1] * exposure, xyz[2] * exposure], gamut), mx = Math.max(1, ...l);
  const lin = l.map((v) => Math.max(0, v) / mx) as unknown as RGB;
  return { linear: lin, encoded: lin.map(encodeSrgb) as unknown as RGB };
}
