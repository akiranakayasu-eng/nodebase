// Hand joint angles from 21 MediaPipe 3D hand landmarks (use `worldLandmarks`: metres, hand-centred, so the result does not depend on the
// picture size or the distance to the camera). Pure functions, app-neutral: any app maps the angles onto its own hand model.
// Flexion = how far a bone turns away from the line of the previous bone (0 = straight), unsigned (hyperextension reads 0).
// Index order: 0 wrist; thumb 1 CMC, 2 MCP, 3 IP, 4 tip; then per finger MCP, PIP, DIP, tip: index 5-8, middle 9-12, ring 13-16, little 17-20.
export interface Lm3 { x: number; y: number; z: number }
export type V = [number, number, number];
export interface ThumbJoints { /** deg, flexion of the metacarpal against the wrist-to-CMC line */ cmc: number; mcp: number; ip: number; /** deg, opening between the thumb metacarpal and the index metacarpal (small = thumb laid along the palm) */ aperture: number }
export interface FingerJoints { mcp: number; pip: number; dip: number; /** deg, spread of the proximal phalanx in the palm plane against its own metacarpal; positive towards the thumb side */ abd: number }
export interface HandJointAngles { thumb: ThumbJoints; index: FingerJoints; middle: FingerJoints; ring: FingerJoints; little: FingerJoints }
/** The flat order used for a bundle port: thumb (cmc, mcp, ip, aperture), then index, middle, ring, little (mcp, pip, dip, abd). 20 values, degrees. */
export const HAND_JOINT_LABELS = ["thumb.cmc", "thumb.mcp", "thumb.ip", "thumb.aperture", ...["index", "middle", "ring", "little"].flatMap((f) => [`${f}.mcp`, `${f}.pip`, `${f}.dip`, `${f}.abd`])] as const;

const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: V) => Math.hypot(a[0], a[1], a[2]);
const unit = (a: V): V => { const l = len(a); return l < 1e-12 ? [0, 0, 0] : [a[0] / l, a[1] / l, a[2] / l]; };
const ang = (a: V, b: V) => { const la = len(a), lb = len(b); return la < 1e-12 || lb < 1e-12 ? 0 : (Math.acos(Math.max(-1, Math.min(1, dot(a, b) / (la * lb)))) * 180) / Math.PI; };

/** Accepts 21 points or a flat x,y,z array (63 numbers). Null when there is no usable hand. */
export function toPoints(w: ArrayLike<Lm3> | ArrayLike<number> | null | undefined): V[] | null {
  if (!w) return null;
  if (w.length === 63 && typeof (w as ArrayLike<number>)[0] === "number") return Array.from({ length: 21 }, (_, i) => [(w as ArrayLike<number>)[3 * i], (w as ArrayLike<number>)[3 * i + 1], (w as ArrayLike<number>)[3 * i + 2]] as V);
  if (w.length < 21 || typeof (w as ArrayLike<Lm3>)[0] !== "object") return null;
  return Array.from({ length: 21 }, (_, i) => { const p = (w as ArrayLike<Lm3>)[i]; return [p.x, p.y, p.z ?? 0] as V; });
}

/** Joint angles of one hand, or null when the points are missing or the hand is degenerate (all points the same). */
export function handJointAngles(world: ArrayLike<Lm3> | ArrayLike<number> | null | undefined): HandJointAngles | null {
  const p = toPoints(world); if (!p || p.some((q) => q.some((c) => !Number.isFinite(c)))) return null;
  const bone = (a: number, b: number) => sub(p[b], p[a]);
  const n = unit(cross(bone(0, 5), bone(0, 17))); if (len(n) === 0) return null; // palm normal (its sign depends on the hand; only the plane is used)
  const long = unit(sub(bone(0, 9), [n[0] * dot(bone(0, 9), n), n[1] * dot(bone(0, 9), n), n[2] * dot(bone(0, 9), n)]));
  let across = unit(cross(n, long)); if (dot(across, bone(17, 5)) < 0) across = [-across[0], -across[1], -across[2]]; // square to `long`, pointing little -> index = towards the thumb side
  const dirDeg = (v: V) => (Math.atan2(dot(v, across), Math.abs(dot(v, long))) * 180) / Math.PI; // direction in the palm plane, 0 = along the middle metacarpal; |long| so a bone bent past 90 deg does not flip the sign (spread of a bent finger is only roughly known)
  const finger = (m: number): FingerJoints => ({ mcp: ang(bone(0, m), bone(m, m + 1)), pip: ang(bone(m, m + 1), bone(m + 1, m + 2)), dip: ang(bone(m + 1, m + 2), bone(m + 2, m + 3)), abd: dirDeg(bone(m, m + 1)) - dirDeg(bone(0, m)) });
  return {
    thumb: { cmc: ang(bone(0, 1), bone(1, 2)), mcp: ang(bone(1, 2), bone(2, 3)), ip: ang(bone(2, 3), bone(3, 4)), aperture: ang(bone(1, 2), bone(0, 5)) },
    index: finger(5), middle: finger(9), ring: finger(13), little: finger(17),
  };
}

/** The 20 values in HAND_JOINT_LABELS order (degrees); an empty array for no hand. */
export function handJointsFlat(world: ArrayLike<Lm3> | ArrayLike<number> | null | undefined): Float32Array {
  const a = handJointAngles(world); if (!a) return new Float32Array(0);
  const t = a.thumb, f = (j: FingerJoints) => [j.mcp, j.pip, j.dip, j.abd];
  return Float32Array.from([t.cmc, t.mcp, t.ip, t.aperture, ...f(a.index), ...f(a.middle), ...f(a.ring), ...f(a.little)]);
}
