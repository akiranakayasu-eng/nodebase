// The 3D view's scene, pure: lines to draw for the takes at one moment, and the projection. Venue coordinates (x right, y up, z forward).
import type { OrbitState } from "../../ui-model/src";
import { BODY_JOINTS } from "../../analysis/src";
import { footprintHull } from "./features";
import type { Take } from "./take";
import type { VenueBody, Room } from "./venue";

type JN = (typeof BODY_JOINTS)[number];
/** Bones of the two skeleton shapes we read (32-joint depth camera, and the COCO-17 subset). A bone is drawn only when both ends are confident. */
export const BONES: [JN, JN][] = [
  ["pelvis", "spine_navel"], ["spine_navel", "spine_chest"], ["spine_chest", "neck"], ["neck", "head"], ["head", "nose"],
  ["neck", "clavicle_l"], ["clavicle_l", "shoulder_l"], ["shoulder_l", "elbow_l"], ["elbow_l", "wrist_l"], ["wrist_l", "hand_l"],
  ["neck", "clavicle_r"], ["clavicle_r", "shoulder_r"], ["shoulder_r", "elbow_r"], ["elbow_r", "wrist_r"], ["wrist_r", "hand_r"],
  ["pelvis", "hip_l"], ["hip_l", "knee_l"], ["knee_l", "ankle_l"], ["ankle_l", "foot_l"], ["pelvis", "hip_r"], ["hip_r", "knee_r"], ["knee_r", "ankle_r"], ["ankle_r", "foot_r"],
  // COCO-17 has no neck / spine / clavicle: connect the shoulders and hips directly
  ["shoulder_l", "shoulder_r"], ["hip_l", "hip_r"], ["shoulder_l", "hip_l"], ["shoulder_r", "hip_r"], ["nose", "eye_l"], ["nose", "eye_r"], ["eye_l", "ear_l"], ["eye_r", "ear_r"],
];
export interface Seg { a: [number, number, number]; b: [number, number, number]; /** take index, or -1 for the room */ take: number; kind: "room" | "bone" | "hull" | "trail" }
const J = (n: JN) => BODY_JOINTS.indexOf(n);
const CONF = 0.3;

/** Index of the last frame at or before t (0 before the start). */
export function frameIndexAt(t: number[], time: number): number { let lo = 0, hi = t.length - 1; if (!t.length) return -1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (t[m] <= time) lo = m; else hi = m - 1; } return lo; }
export function bodySegs(b: VenueBody, take: number): Seg[] {
  const out: Seg[] = [];
  for (const [p, q] of BONES) { const A = b.joints[J(p)], B = b.joints[J(q)]; if (A.conf > CONF && B.conf > CONF) out.push({ a: [A.x, A.y, A.z], b: [B.x, B.y, B.z], take, kind: "bone" }); }
  const h = footprintHull(b); for (let i = 0; i < h.length && h.length > 1; i++) { const u = h[i], v = h[(i + 1) % h.length]; out.push({ a: [u[0], 0, u[1]], b: [v[0], 0, v[1]], take, kind: "hull" }); }
  return out;
}
export function roomSegs(room: Room): Seg[] {
  const [x0, x1] = room.x, [z0, z1] = room.z, c: [number, number][] = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], out: Seg[] = [];
  for (let i = 0; i < 4; i++) { const u = c[i], v = c[(i + 1) % 4]; out.push({ a: [u[0], 0, u[1]], b: [v[0], 0, v[1]], take: -1, kind: "room" }); if (room.height > 0) { out.push({ a: [u[0], room.height, u[1]], b: [v[0], room.height, v[1]], take: -1, kind: "room" }, { a: [u[0], 0, u[1]], b: [u[0], room.height, u[1]], take: -1, kind: "room" }); } }
  return out;
}
/** Everything to draw at `time`: the room, and for each take the bodies of the frame at that time plus the pelvis trail of the last `trailSec` seconds. */
export function sceneAt(takes: Take[], time: number, room: Room | undefined, trailSec = 2): Seg[] {
  const out: Seg[] = room ? roomSegs(room) : [];
  takes.forEach((tk, ti) => {
    const i = frameIndexAt(tk.t, time); if (i < 0) return; const f = tk.frames[i]; if (!f || time > tk.t[tk.t.length - 1] + 1e-9) return;
    for (const b of f.bodies) out.push(...bodySegs(b, ti));
    f.bodies.forEach((_, bi) => { let prev: [number, number, number] | null = null; for (let k = Math.max(0, frameIndexAt(tk.t, time - trailSec)); k <= i; k++) { const p = tk.frames[k]?.bodies[bi]?.joints[J("pelvis")]; if (!p || p.conf <= CONF) { prev = null; continue; } const cur: [number, number, number] = [p.x, 0, p.z]; if (prev) out.push({ a: prev, b: cur, take: ti, kind: "trail" }); prev = cur; } });
  });
  return out;
}
/** Bounds of every confident joint of every take (and the room): where the automatic camera looks. Null when there is nothing. */
export function sceneBounds(takes: Take[], room?: Room): { min: [number, number, number]; max: [number, number, number] } | null {
  let mn: [number, number, number] = [Infinity, Infinity, Infinity], mx: [number, number, number] = [-Infinity, -Infinity, -Infinity], any = false;
  const add = (x: number, y: number, z: number) => { any = true; mn = [Math.min(mn[0], x), Math.min(mn[1], y), Math.min(mn[2], z)]; mx = [Math.max(mx[0], x), Math.max(mx[1], y), Math.max(mx[2], z)]; };
  for (const tk of takes) for (let i = 0; i < tk.frames.length; i += Math.max(1, Math.floor(tk.frames.length / 200))) for (const b of tk.frames[i].bodies) for (const p of b.joints) if (p.conf > CONF) add(p.x, p.y, p.z);
  if (room) { add(room.x[0], 0, room.z[0]); add(room.x[1], Math.max(room.height, 0), room.z[1]); }
  return any ? { min: mn, max: mx } : null;
}
/** The automatic camera (home): look at the centre of the bounds from the front-right, far enough to see it all. */
export function homeCamera(takes: Take[], room?: Room): OrbitState {
  const b = sceneBounds(takes, room); if (!b) return { yawDeg: -34, pitchDeg: 20, distance: 6, target: [0, 1, 0] };
  const c = b.min.map((v, i) => (v + b.max[i]) / 2) as [number, number, number]; const d = Math.hypot(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]);
  return { yawDeg: -34, pitchDeg: 20, distance: Math.max(1.5, d * 1.1), target: c };
}
/** Screen position of a world point (the base's convention: pixels per unit = 1.1 * short side / distance, the same the base's pan assumes). */
export function project(cam: OrbitState, w: number, h: number, p: [number, number, number]): [number, number] {
  const yo = (-cam.yawDeg * Math.PI) / 180, po = (cam.pitchDeg * Math.PI) / 180, cy = Math.cos(yo), sy = Math.sin(yo), cp = Math.cos(po), sp = Math.sin(po), s = (Math.min(w, h) * 1.1) / cam.distance;
  const X = p[0] - cam.target[0], Y = p[1] - cam.target[1], Z = p[2] - cam.target[2], x1 = X * cy + Z * sy, z1 = -X * sy + Z * cy, y1 = Y * cp - z1 * sp;
  return [w / 2 + x1 * s, h / 2 - y1 * s];
}
