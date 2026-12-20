// Space-relation features, one number per person per frame. Pure functions of one VenueFrame.
// Every feature carries its basis. `definition` = a geometric definition (no empirical value inside); anything that needs an empirical
// threshold would say so under `basis` as "no source" and the screen must show it. Nothing here is guessed from a model of how people move.
import { JOINT_COUNT } from "../../analysis/src";
import { J, type Pt, type Room, type VenueBody } from "./venue";

export interface FeatureDef { id: string; unit: string; en: string; ja: string; basis: string }
export const FEATURES: FeatureDef[] = [
  { id: "wall", unit: "m", en: "Distance to nearest wall", ja: "いちばん近い壁までの距離", basis: "definition: min over the 4 room edges of the distance from the pelvis, projected on the floor" },
  { id: "footprint", unit: "m²", en: "Floor area covered", ja: "床で占める面積", basis: "definition: area of the convex hull of all confident joints projected on the floor" },
  { id: "partner", unit: "m", en: "Distance to the nearest other person", ja: "いちばん近い相手との距離", basis: "definition: floor distance between pelvises (no value without a second person)" },
  { id: "height", unit: "m", en: "Height of the body centre", ja: "体の中心の高さ", basis: "definition: mean y of the confident joints (venue y up, floor = 0)" },
  { id: "reach", unit: "m", en: "Reach (widest hand-to-pelvis distance)", ja: "広がり（骨盤から手先までの最大距離）", basis: "definition: max 3D distance from pelvis to hand_l / hand_r" },
];
const ok = (p: Pt) => p.conf > 0.3 && Number.isFinite(p.x + p.y + p.z);
const pelvis = (b: VenueBody) => b.joints[J("pelvis")];
const NaNv = Number.NaN;

export function wallDistance(b: VenueBody, room?: Room): number {
  const p = pelvis(b); if (!room || !ok(p)) return NaNv; // no room given (e.g. a public dataset whose studio is unknown) -> no value, never a guess
  return Math.min(p.x - room.x[0], room.x[1] - p.x, p.z - room.z[0], room.z[1] - p.z);
}
/** Convex hull of floor points (counter-clockwise, no repeated first point); fewer than 3 points give the points themselves. */
export function convexHull(pts: [number, number][]): [number, number][] {
  const s = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]); if (s.length < 3) return s;
  const cross = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const h: [number, number][] = [];
  for (const p of s) { while (h.length >= 2 && cross(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); }
  const lo = h.length + 1; for (let i = s.length - 2; i >= 0; i--) { const p = s[i]; while (h.length >= lo && cross(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); }
  h.pop(); return h;
}
function hullArea(pts: [number, number][]): number {
  const h = convexHull(pts); if (h.length < 3) return 0; let a = 0; for (let i = 0; i < h.length; i++) { const q = h[(i + 1) % h.length]; a += h[i][0] * q[1] - q[0] * h[i][1]; } return Math.abs(a) / 2;
}
/** The floor outline behind the "footprint" number: hull of all confident joints on the floor. */
export function footprintHull(b: VenueBody): [number, number][] { return convexHull(b.joints.filter(ok).map((p) => [p.x, p.z] as [number, number])); }
export function footprint(b: VenueBody): number { return hullArea(b.joints.filter(ok).map((p) => [p.x, p.z] as [number, number])); }
export function partnerDistance(b: VenueBody, others: VenueBody[]): number {
  const p = pelvis(b); if (!ok(p)) return NaNv; let best = NaNv;
  for (const o of others) { const q = pelvis(o); if (!ok(q)) continue; const d = Math.hypot(p.x - q.x, p.z - q.z); if (!(d >= best)) best = d; }
  return best;
}
export function bodyHeight(b: VenueBody): number { const v = b.joints.filter(ok); return v.length ? v.reduce((s, p) => s + p.y, 0) / v.length : NaNv; }
export function reach(b: VenueBody): number {
  const p = pelvis(b); if (!ok(p)) return NaNv; let m = 0;
  for (const n of ["hand_l", "hand_r"] as const) { const h = b.joints[J(n)]; if (ok(h)) m = Math.max(m, Math.hypot(h.x - p.x, h.y - p.y, h.z - p.z)); }
  return m;
}
/** All features of every person in one frame: [personIndex][featureId]. */
export function frameFeatures(bodies: VenueBody[], room?: Room): Record<string, number>[] {
  return bodies.map((b, i) => ({ wall: wallDistance(b, room), footprint: footprint(b), partner: partnerDistance(b, bodies.filter((_, k) => k !== i)), height: bodyHeight(b), reach: reach(b) }));
}
void JOINT_COUNT;
