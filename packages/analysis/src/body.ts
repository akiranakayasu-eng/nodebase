// Depth / skeleton input, pure parts: read one frame of a body-tracking stream (JSON) into plain numbers and derive what the nodes need.
// The frame form follows the Windows-side bridge of the Kinect-type sensor (README + sample checked 2026-12-18): present, n_fg, grid, centroid [x,y,z],
// velocity [x,y,z] (m/s), bbox_min/bbox_max, width/height/depth, nearest_z, t, and with --skeleton `bodies: [{ id, joints: { pelvis: [x,y,z,conf], ... } }]`
// (32 joints keyed by name, metres, x right / y DOWN / z away from the sensor, conf an integer 0..3). When the person is absent the centroid etc. are missing.
// The reader is also tolerant: joints may be an array in stream order, objects ({x,y,z,conf}) or arrays ([x,y,z,conf]); anything missing becomes 0. No device and no app names here; the stream itself (WebSocket / recording) is in packages/ui.

/** The 32 joints of the Azure-Kinect-type skeleton, in stream order (names as the bridge sends them: _l / _r for left / right). */
export const BODY_JOINTS = ["pelvis", "spine_navel", "spine_chest", "neck", "clavicle_l", "shoulder_l", "elbow_l", "wrist_l", "hand_l", "handtip_l", "thumb_l", "clavicle_r", "shoulder_r", "elbow_r", "wrist_r", "hand_r", "handtip_r", "thumb_r", "hip_l", "knee_l", "ankle_l", "foot_l", "hip_r", "knee_r", "ankle_r", "foot_r", "head", "nose", "eye_l", "ear_l", "eye_r", "ear_r"] as const;
export type JointName = (typeof BODY_JOINTS)[number];
export const JOINT_COUNT = BODY_JOINTS.length;

export interface Body { id: number; /** x,y,z (metres) and confidence 0..1 per joint: JOINT_COUNT * 4 numbers */ joints: Float32Array }
export interface BodyFrame { present: boolean; count: number; /** centre of the (first) body, metres */ center: [number, number, number]; /** m/s as sent, or derived by BodyTracker */ speed: number; /** share of the picture that is foreground, 0..1 */ foreground: number; /** metres: distance of the nearest foreground point (0 if none) */ nearest: number; /** metres: size of the foreground box */ size: [number, number, number]; bodies: Body[]; t: number }
export const emptyFrame = (): BodyFrame => ({ present: false, count: 0, center: [0, 0, 0], speed: 0, foreground: 0, nearest: 0, size: [0, 0, 0], bodies: [], t: 0 });

const num = (v: unknown, d = 0): number => { const n = Number(v); return Number.isFinite(n) ? n : d; };
const vec3 = (v: unknown): [number, number, number] => Array.isArray(v) ? [num(v[0]), num(v[1]), num(v[2])] : v && typeof v === "object" ? [num((v as Record<string, unknown>).x), num((v as Record<string, unknown>).y), num((v as Record<string, unknown>).z)] : [0, 0, 0];
const joint = (j: unknown): [number, number, number, number] => {
  if (Array.isArray(j)) return [num(j[0]), num(j[1]), num(j[2]), num(j[3], 1)];
  if (j && typeof j === "object") { const o = j as Record<string, unknown>; const p = o.pos ?? o.position; const [x, y, z] = p ? vec3(p) : [num(o.x), num(o.y), num(o.z)]; return [x, y, z, num(o.conf ?? o.confidence ?? o.c ?? o.score, 1)]; }
  return [0, 0, 0, 0];
};
/** The bridge sends [x,y,z,conf] with an integer conf 0..3; make it 0..1. */
const namedJoint = (j: unknown): unknown => (Array.isArray(j) ? [j[0], j[1], j[2], Math.min(1, Math.max(0, num(j[3], 3) / 3))] : j);
/** Reads one frame (an object, or a JSON string / line). Never throws; bad input gives an empty frame. */
export function parseBodyFrame(input: unknown): BodyFrame {
  let o: unknown = input; if (typeof input === "string") { try { o = JSON.parse(input); } catch { return emptyFrame(); } }
  if (!o || typeof o !== "object") return emptyFrame(); const r = o as Record<string, unknown>;
  const bodies: Body[] = (Array.isArray(r.bodies) ? r.bodies : []).map((b, i) => {
    const br = (b ?? {}) as Record<string, unknown>; const js: unknown[] = Array.isArray(br.joints) ? br.joints : Array.isArray(b) ? (b as unknown[]) : br.joints && typeof br.joints === "object" ? BODY_JOINTS.map((n) => namedJoint((br.joints as Record<string, unknown>)[n])) : []; const a = new Float32Array(JOINT_COUNT * 4);
    for (let k = 0; k < JOINT_COUNT; k++) a.set(joint(js[k]), k * 4);
    return { id: num(br.id, i), joints: a };
  });
  const present = r.present !== undefined ? Boolean(r.present) : bodies.length > 0 || num(r.count) > 0;
  const count = bodies.length || num(r.count, present ? 1 : 0);
  let center = vec3(r.centroid ?? r.center ?? r.com); if (!center.some((x) => x !== 0) && bodies.length) center = bodyCenter(bodies[0]);
  const vel = r.velocity ?? r.vel; const speed = typeof vel === "number" ? Math.abs(vel) : vel ? Math.hypot(...vec3(vel)) : num(r.speed);
  return { present, count, center, speed, foreground: Math.min(1, Math.max(0, num(r.foreground ?? r.fg ?? r.foreground_ratio ?? fgShare(r)))), nearest: num(r.nearest_z ?? r.nearest), size: [num(r.width), num(r.height), num(r.depth)], bodies, t: num(r.t ?? r.time ?? r.ts) };
}
/** The bridge sends the foreground as `mask` (base64 bits of a `grid` [w,h], 80x72): the share of cells set = how much of the picture is foreground. */
const fgShare = (r: Record<string, unknown>): number => {
  const g = r.grid; const cells = Array.isArray(g) ? num(g[0]) * num(g[1]) : 0; if (!cells || typeof r.mask !== "string") return 0;
  try { const bin = atob(r.mask); let on = 0; for (let i = 0; i < bin.length; i++) { let v = bin.charCodeAt(i); while (v) { on += v & 1; v >>= 1; } } return Math.min(1, on / cells); } catch { return 0; }
};
/** Mean of the joints that are confident (> 0.3); falls back to the pelvis. */
export function bodyCenter(b: Body): [number, number, number] {
  let x = 0, y = 0, z = 0, n = 0; for (let k = 0; k < JOINT_COUNT; k++) { const i = k * 4; if (b.joints[i + 3] > 0.3) { x += b.joints[i]; y += b.joints[i + 1]; z += b.joints[i + 2]; n++; } }
  return n ? [x / n, y / n, z / n] : [b.joints[0], b.joints[1], b.joints[2]];
}
/** x,y,z,confidence of joint `k` (index or name) of body `bi`; zeros if there is no such body. */
export function jointOf(f: BodyFrame, bi: number, k: number | JointName): [number, number, number, number] {
  const idx = typeof k === "number" ? k : BODY_JOINTS.indexOf(k); const b = f.bodies[bi]; if (!b || idx < 0 || idx >= JOINT_COUNT) return [0, 0, 0, 0];
  const i = idx * 4; return [b.joints[i], b.joints[i + 1], b.joints[i + 2], b.joints[i + 3]];
}
/** Smooths the frames and fills in `speed` (m/s of the centre) when the stream does not send one. */
export class BodyTracker {
  private prev: BodyFrame | null = null;
  update(f: BodyFrame, dt: number): BodyFrame {
    let speed = f.speed; if (!speed && this.prev?.present && f.present && dt > 0) speed = Math.hypot(f.center[0] - this.prev.center[0], f.center[1] - this.prev.center[1], f.center[2] - this.prev.center[2]) / dt;
    const out = { ...f, speed }; this.prev = out; return out;
  }
}
