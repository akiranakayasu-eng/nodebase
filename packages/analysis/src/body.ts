// Depth / skeleton input, pure parts: read one frame of a body-tracking stream (JSON) into plain numbers and derive what the nodes need.
// The frame form follows the Windows-side bridge of the Kinect-type sensor: presence, centroid, velocity, foreground and `bodies`, each with
// 32 joints (metres, with a confidence). The reader is tolerant: joints may be objects ({x,y,z,conf|confidence|c}) or arrays ([x,y,z,conf]);
// anything missing becomes 0. No device and no app names here; the stream itself (WebSocket / recording) is in packages/ui.

/** The 32 joints of the Azure-Kinect-type skeleton, in stream order. */
export const BODY_JOINTS = ["pelvis", "spine_navel", "spine_chest", "neck", "clavicle_left", "shoulder_left", "elbow_left", "wrist_left", "hand_left", "handtip_left", "thumb_left", "clavicle_right", "shoulder_right", "elbow_right", "wrist_right", "hand_right", "handtip_right", "thumb_right", "hip_left", "knee_left", "ankle_left", "foot_left", "hip_right", "knee_right", "ankle_right", "foot_right", "head", "nose", "eye_left", "ear_left", "eye_right", "ear_right"] as const;
export type JointName = (typeof BODY_JOINTS)[number];
export const JOINT_COUNT = BODY_JOINTS.length;

export interface Body { id: number; /** x,y,z (metres) and confidence 0..1 per joint: JOINT_COUNT * 4 numbers */ joints: Float32Array }
export interface BodyFrame { present: boolean; count: number; /** centre of the (first) body, metres */ center: [number, number, number]; /** m/s as sent, or derived by BodyTracker */ speed: number; /** share of the picture that is foreground, 0..1 */ foreground: number; bodies: Body[]; t: number }
export const emptyFrame = (): BodyFrame => ({ present: false, count: 0, center: [0, 0, 0], speed: 0, foreground: 0, bodies: [], t: 0 });

const num = (v: unknown, d = 0): number => { const n = Number(v); return Number.isFinite(n) ? n : d; };
const vec3 = (v: unknown): [number, number, number] => Array.isArray(v) ? [num(v[0]), num(v[1]), num(v[2])] : v && typeof v === "object" ? [num((v as Record<string, unknown>).x), num((v as Record<string, unknown>).y), num((v as Record<string, unknown>).z)] : [0, 0, 0];
const joint = (j: unknown): [number, number, number, number] => {
  if (Array.isArray(j)) return [num(j[0]), num(j[1]), num(j[2]), num(j[3], 1)];
  if (j && typeof j === "object") { const o = j as Record<string, unknown>; const p = o.pos ?? o.position; const [x, y, z] = p ? vec3(p) : [num(o.x), num(o.y), num(o.z)]; return [x, y, z, num(o.conf ?? o.confidence ?? o.c ?? o.score, 1)]; }
  return [0, 0, 0, 0];
};
/** Reads one frame (an object, or a JSON string / line). Never throws; bad input gives an empty frame. */
export function parseBodyFrame(input: unknown): BodyFrame {
  let o: unknown = input; if (typeof input === "string") { try { o = JSON.parse(input); } catch { return emptyFrame(); } }
  if (!o || typeof o !== "object") return emptyFrame(); const r = o as Record<string, unknown>;
  const bodies: Body[] = (Array.isArray(r.bodies) ? r.bodies : []).map((b, i) => {
    const br = (b ?? {}) as Record<string, unknown>; const js = Array.isArray(br.joints) ? br.joints : Array.isArray(b) ? (b as unknown[]) : []; const a = new Float32Array(JOINT_COUNT * 4);
    for (let k = 0; k < JOINT_COUNT; k++) a.set(joint(js[k]), k * 4);
    return { id: num(br.id, i), joints: a };
  });
  const present = r.present !== undefined ? Boolean(r.present) : bodies.length > 0 || num(r.count) > 0;
  const count = bodies.length || num(r.count, present ? 1 : 0);
  let center = vec3(r.centroid ?? r.center ?? r.com); if (!center.some((x) => x !== 0) && bodies.length) center = bodyCenter(bodies[0]);
  const vel = r.velocity ?? r.vel; const speed = typeof vel === "number" ? Math.abs(vel) : vel ? Math.hypot(...vec3(vel)) : num(r.speed);
  return { present, count, center, speed, foreground: Math.min(1, Math.max(0, num(r.foreground ?? r.fg ?? r.foreground_ratio))), bodies, t: num(r.t ?? r.time ?? r.ts) };
}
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
