// Depth / skeleton input for any app: a body-tracking stream (JSON frames: presence, centre, speed, foreground, 32-joint bodies) from a
// WebSocket, or a recording played back (one JSON frame per line) for use without the sensor. A small store plus nodes; what the values drive is the
// app's plugin. App-neutral. Nothing starts by itself: the person gives an address and presses connect, or loads a recording. No picture is handled here.
import { BodyTracker, emptyFrame, jointOf, parseBodyFrame, BODY_JOINTS, JOINT_COUNT, type BodyFrame } from "../../analysis/src";
import type { NodeTypeDef, Plugin, PortDef } from "../../core/src";

export type BodySource = "off" | "socket" | "recording";
export interface BodyInput { source: BodySource; url: string; frame: BodyFrame; /** frames seen since it was switched on */ frames: number; error: string; recording: number }
const state: BodyInput = { source: "off", url: "", frame: emptyFrame(), frames: 0, error: "", recording: 0 };
let ver = 0; const subs = new Set<() => void>(); const emit = () => { ver++; subs.forEach((f) => f()); };
export const bodyState = (): BodyInput => state;
export const bodyVersion = (): number => ver;
export const subscribeBody = (f: () => void): (() => void) => { subs.add(f); return () => { subs.delete(f); }; };

const tracker = new BodyTracker(); let last = 0;
/** Feed one frame (also used by the sources below, and by tests). */
export function pushBodyFrame(raw: unknown, nowMs = Date.now()): void { const dt = last ? (nowMs - last) / 1000 : 0; last = nowMs; state.frame = tracker.update(parseBodyFrame(raw), dt); state.frames++; state.error = ""; emit(); }

let stop: (() => void) | null = null;
export function stopBody(): void { stop?.(); stop = null; state.source = "off"; state.frame = emptyFrame(); state.frames = 0; last = 0; emit(); }
/** Connect to a stream, e.g. ws://192.0.2.10:9101. Reconnects are the person's choice (press connect again). */
export function connectBody(url: string, make: (u: string) => WebSocket = (u) => new WebSocket(u)): void {
  stopBody(); state.url = url; state.source = "socket";
  try {
    const ws = make(url); ws.onmessage = (e) => pushBodyFrame(typeof e.data === "string" ? e.data : "");
    ws.onerror = () => { state.error = "Could not connect"; emit(); }; ws.onclose = () => { if (state.source === "socket") { state.error ||= "Closed"; state.source = "off"; emit(); } };
    stop = () => { ws.onclose = null; ws.close(); };
  } catch (e) { state.error = String((e as Error).message ?? e); state.source = "off"; }
  emit();
}
/** Play a recording (text with one JSON frame per line, e.g. features.jsonl) in a loop at `fps` (default 30). */
export function playBodyRecording(text: string, fps = 30): void {
  stopBody(); const lines = text.split(/\r?\n/).filter((l) => l.trim()); if (!lines.length) { state.error = "Empty recording"; emit(); return; }
  state.source = "recording"; state.recording = lines.length; let i = 0; const id = setInterval(() => { pushBodyFrame(lines[i % lines.length]); i++; }, 1000 / Math.max(1, fps));
  stop = () => clearInterval(id); emit();
}

// ---- nodes ----
const bundle = (name: string): PortDef => ({ name, type: "bundle", default: Float32Array.of(0) });
const one = (v: number) => Float32Array.of(v);
const node = (type: string, outs: string[], pick: (p: Record<string, unknown>, f: BodyFrame) => Record<string, number>, extra: Partial<NodeTypeDef> = {}): NodeTypeDef => ({ type, params: [], inputs: () => [], outputs: () => outs.map(bundle), timeDependent: true, ...extra,
  evaluate(c) { const v = pick(c.params, state.frame); for (const k of outs) c.outputs[k] = one(Number(v[k] ?? 0)); } });
const idx = (v: unknown, d = 0) => Math.max(0, Math.round(Number(v) || d));
export const bodyNodeTypes: NodeTypeDef[] = [
  node("sense.body.presence", ["present", "count", "speed", "foreground", "nearest"], (_p, f) => ({ present: f.present ? 1 : 0, count: f.count, speed: f.speed, foreground: f.foreground, nearest: f.nearest }), { category: "Input/Body", help: { summary: "Is anyone there (0/1), how many, how fast the centre moves (m/s), how much of the picture is foreground (0..1) and the distance of the nearest point (m). Connect the stream in the Body input panel.", ports: { present: "0/1", count: "people", speed: "m/s", foreground: "0..1", nearest: "metres" } } }),
  node("sense.body.size", ["w", "h", "d"], (_p, f) => ({ w: f.size[0], h: f.size[1], d: f.size[2] }), { category: "Input/Body", help: { summary: "Size of the foreground box (metres): width, height, depth.", ports: { w: "metres", h: "metres", d: "metres" } } }),
  node("sense.body.center", ["x", "y", "z"], (_p, f) => ({ x: f.center[0], y: f.center[1], z: f.center[2] }), { category: "Input/Body", help: { summary: "Where the person is, in metres from the sensor: x right, y DOWN, z away from the sensor.", ports: { x: "metres", y: "metres", z: "metres (distance)" } } }),
  node("sense.body.joint", ["x", "y", "z", "conf"], (p, f) => { const [x, y, z, c] = jointOf(f, idx(p.body), idx(p.joint, 26)); return { x, y, z, conf: c }; }, { category: "Input/Body", params: [{ name: "joint", default: 26, min: 0, max: JOINT_COUNT - 1, primary: true }, { name: "body", default: 0, min: 0, max: 7 }], help: { summary: `One joint of one person (metres, with confidence). joint 0..${JOINT_COUNT - 1}: ${BODY_JOINTS.map((n, i) => `${i} ${n}`).join(", ")}.`, ports: { x: "metres", y: "metres", z: "metres", conf: "0..1" } } }),
  node("sense.body.hands", ["lx", "ly", "lz", "rx", "ry", "rz"], (p, f) => { const l = jointOf(f, idx(p.body), "hand_l"), r = jointOf(f, idx(p.body), "hand_r"); return { lx: l[0], ly: l[1], lz: l[2], rx: r[0], ry: r[1], rz: r[2] }; }, { category: "Input/Body", params: [{ name: "body", default: 0, min: 0, max: 7 }], help: { summary: "Both hands of one person (metres).", ports: { lx: "left x", ly: "left y", lz: "left z", rx: "right x", ry: "right y", rz: "right z" } } }),
];
export const bodyPlugin: Plugin = { id: "sense-body", version: "0.1.0", name: "Body input", description: "Depth / skeleton stream (presence, centre, speed, 32 joints) as nodes.", register(host) { bodyNodeTypes.forEach((n) => host.registerNodeType(n)); } };
