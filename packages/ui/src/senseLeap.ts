// Leap-style depth hand tracker as a hand source: reads the Ultraleap Tracking WebSocket (the same service for the first Leap Motion and the Controller 2), and fills a `HandSource` with the
// usual numbers plus per-bone orientation (`HandBones`). App-neutral. Nothing connects by itself: a person presses Start. Every failure (no service, socket closed, bad frame) ends in a status
// string and nothing throws. A recorded stream (JSON Lines, one frame per line) can be replayed through the same code for tests.
// The frame shape is the service's JSON v6 ("hands" + "pointables" with `bases`); a `hands[].fingers[].bones[]` shape is read too. NOT yet checked against a real device (see docs/leap-source.md).
import { handFeatures, type Landmark } from "../../analysis/src";
import { handSource, handLog, FINGER_NAMES, type BoneFrame, type FingerName, type HandBones, type HandSample, type HandSource, type HandStatus, type Vec3 } from "./senseHand";

export const LEAP_URL = "ws://127.0.0.1:6437/v6.json";
const v3 = (a: unknown): Vec3 | null => Array.isArray(a) && a.length >= 3 && a.slice(0, 3).every((x) => typeof x === "number" && Number.isFinite(x)) ? [a[0], a[1], a[2]] as Vec3 : null;
const basis3 = (a: unknown): [Vec3, Vec3, Vec3] | null => { if (!Array.isArray(a) || a.length < 3) return null; const r = [v3(a[0]), v3(a[1]), v3(a[2])]; return r.every(Boolean) ? (r as [Vec3, Vec3, Vec3]) : null; };
const ID3: [Vec3, Vec3, Vec3] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const mid = (a: Vec3, b: Vec3): Vec3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => !!x && typeof x === "object" && !Array.isArray(x);

/** One hand of a v6 frame → bones. `pt` are its pointables (type 0..4 = thumb..pinky). Returns null when a finger is missing or malformed. */
function bonesOf(hand: Obj, pt: Obj[]): HandBones | null {
  const fingers = {} as Record<FingerName, BoneFrame[]>; const carps: Vec3[] = [];
  // shape B: hands[].fingers[].bones[] (prevJoint, nextJoint, basis)
  if (Array.isArray(hand.fingers) && hand.fingers.length >= 5 && isObj(hand.fingers[0]) && Array.isArray((hand.fingers[0] as Obj).bones)) {
    for (const f of hand.fingers as Obj[]) { const ty = Number(f.type); if (!(ty >= 0 && ty <= 4)) continue; const bs = (f.bones as Obj[]).map((b): BoneFrame | null => { const a = v3(b.prevJoint), n = v3(b.nextJoint); return a && n ? { prev: a, next: n, basis: basis3(b.basis) ?? ID3 } : null; });
      if (bs.length < 4 || bs.slice(0, 4).some((b) => !b)) return null; fingers[FINGER_NAMES[ty]] = bs.slice(0, 4) as BoneFrame[]; carps.push((bs[0] as BoneFrame).prev); }
  } else {
    for (const f of pt) { const ty = Number(f.type); if (!(ty >= 0 && ty <= 4)) continue; const carp = v3(f.carpPosition), mcp = v3(f.mcpPosition), pip = v3(f.pipPosition), dip = v3(f.dipPosition), tip = v3(f.btipPosition) ?? v3(f.tipPosition); if (!carp || !mcp || !pip || !dip || !tip) return null;
      const b = Array.isArray(f.bases) ? (f.bases as unknown[]).map(basis3) : []; const chain = [carp, mcp, pip, dip, tip];
      fingers[FINGER_NAMES[ty]] = [0, 1, 2, 3].map((i) => ({ prev: chain[i], next: chain[i + 1], basis: b[i] ?? ID3 })); carps.push(carp); }
  }
  if (FINGER_NAMES.some((n) => !fingers[n])) return null;
  const palm = v3(hand.palmPosition); const out: HandBones = { fingers };
  if (palm) out.palm = { position: palm, basis: basis3(hand.basis) ?? ID3 };
  const w = v3((hand.arm as Obj | undefined)?.nextJoint) ?? v3(hand.wristPosition); out.wrist = w ?? (carps.length ? carps.reduce((s, c) => [s[0] + c[0] / carps.length, s[1] + c[1] / carps.length, s[2] + c[2] / carps.length] as Vec3, [0, 0, 0] as Vec3) : undefined);
  return out;
}
/** The 21 MediaPipe-order points (mm → metres, y down like the webcam tracker's world points) from the bones. Thumb: the tracker's chain carp-mcp-pip-dip-tip maps to CMC, MCP, IP, TIP as mcp, pip, dip, tip. */
export function leapWorldPoints(b: HandBones): Landmark[] {
  const m = (p: Vec3): Landmark => ({ x: p[0] / 1000, y: -p[1] / 1000, z: p[2] / 1000 }); const out: Landmark[] = [m(b.wrist ?? b.fingers.middle[0].prev)];
  const th = b.fingers.thumb; out.push(m(th[1].prev), m(th[2].prev), m(th[3].prev), m(th[3].next));
  for (const n of ["index", "middle", "ring", "pinky"] as FingerName[]) { const f = b.fingers[n]; out.push(m(f[1].prev), m(f[2].prev), m(f[3].prev), m(f[3].next)); }
  return out;
}
/** Hand-plane "picture" for the shared features: x and depth (z) of a palm-down hand, 0..1 over ±200 mm. */
const plane = (b: HandBones): Landmark[] => leapWorldPoints(b).map((p) => ({ x: 0.5 + p.x * 1000 / 400, y: 0.5 + (p.z ?? 0) * 1000 / 400 }));

/** One tracker frame (a parsed JSON object) → hands for a HandSource. Frames without hands give []; malformed hands are skipped. Never throws. */
export function leapFrameToSamples(frame: unknown): HandSample[] {
  try {
    if (!isObj(frame) || !Array.isArray(frame.hands)) return [];
    const pts = Array.isArray(frame.pointables) ? (frame.pointables as unknown[]).filter(isObj) : []; const out: HandSample[] = [];
    for (const h of frame.hands as unknown[]) { if (!isObj(h)) continue; const bones = bonesOf(h, pts.filter((p) => p.handId === h.id)); if (!bones) continue;
      const side = h.type === "left" || h.type === "right" ? h.type : undefined; const pp = bones.palm?.position ?? mid(bones.fingers.index[1].prev, bones.fingers.pinky[1].prev);
      const f = { ...handFeatures(plane(bones), false), x: Math.min(1, Math.max(0, 0.5 + pp[0] / 400)), y: Math.min(1, Math.max(0, 1 - (pp[1] - 50) / 400)), present: 1 as const };
      out.push({ f, world: leapWorldPoints(bones), image: null, side, bones }); }
    return out;
  } catch { return []; }
}

export interface SocketLike { onopen: null | (() => void); onmessage: null | ((e: { data: unknown }) => void); onclose: null | (() => void); onerror: null | (() => void); send(s: string): void; close(): void }
export interface LeapOpts { url?: string; source?: HandSource; onStatus?(s: HandStatus, detail?: string): void; /** for tests: how a socket is made */ socket?(url: string): SocketLike }
/** Connect to the tracking service (a person pressed Start). Never throws; the status says what happened ("starting" → "running", or "unavailable" with the reason). `stop()` closes the socket. */
export function startLeap(o: LeapOpts = {}): { stop(): void; status(): HandStatus } {
  const src = o.source ?? handSource; let status: HandStatus = "idle", sock: SocketLike | null = null, closed = false, frames = 0;
  const set = (s: HandStatus, d?: string) => { status = s; o.onStatus?.(s, d); };
  const stop = () => { closed = true; try { sock?.close(); } catch { /* ignore */ } sock = null; src.setAll([]); if (status === "running" || status === "starting") set("stopped"); };
  set("starting"); handLog(`leap: connecting ${o.url ?? LEAP_URL}`);
  try {
    const url = o.url ?? LEAP_URL; sock = o.socket ? o.socket(url) : (new (globalThis as unknown as { WebSocket: new (u: string) => SocketLike }).WebSocket(url));
    sock.onopen = () => { handLog("leap: connected"); try { sock?.send(JSON.stringify({ focused: true })); sock?.send(JSON.stringify({ background: true })); } catch { /* ignore */ } set("running"); };
    sock.onmessage = (e) => { try { const d = typeof e.data === "string" ? JSON.parse(e.data) : null; if (d && Array.isArray(d.hands)) { frames++; src.setAll(leapFrameToSamples(d)); } } catch { /* a bad frame is skipped */ } };
    sock.onerror = () => { if (!closed && status !== "running") set("unavailable", "cannot connect to the tracking service"); };
    sock.onclose = () => { if (closed) return; src.setAll([]); set(status === "running" ? "stopped" : "unavailable", frames ? "connection closed" : "cannot connect to the tracking service"); };
  } catch (e) { handLog("leap: failed", e); set("unavailable", String((e as Error)?.message ?? e)); }
  return { stop, status: () => status };
}

/** Collects raw frames to a JSON Lines text (one frame per line) that `replayLeap` can play again. */
export function createLeapRecorder() { const lines: string[] = []; return { push(frame: unknown) { try { lines.push(JSON.stringify(frame)); } catch { /* ignore */ } }, toJsonl: () => lines.join("\n"), count: () => lines.length }; }
/** Play recorded frames (JSON Lines) into a HandSource at their own pace (`timestamp`, µs) × `speed`; `schedule` makes it testable. Bad lines are skipped. */
export function replayLeap(jsonl: string, o: { source?: HandSource; speed?: number; loop?: boolean; schedule?(cb: () => void, ms: number): () => void; onStatus?(s: HandStatus): void } = {}): { stop(): void; status(): HandStatus } {
  const src = o.source ?? handSource, sch = o.schedule ?? ((cb, ms) => { const id = setTimeout(cb, ms); return () => clearTimeout(id); }), speed = o.speed && o.speed > 0 ? o.speed : 1;
  const frames = jsonl.split("\n").map((l) => { try { return l.trim() ? JSON.parse(l) : null; } catch { return null; } }).filter(isObj); let i = 0, status: HandStatus = "idle", cancel = () => {};
  const set = (s: HandStatus) => { status = s; o.onStatus?.(s); };
  if (!frames.length) { set("unavailable"); return { stop() {}, status: () => status }; }
  const step = () => { const f = frames[i]; src.setAll(leapFrameToSamples(f)); const t0 = Number(f.timestamp), next = frames[i + 1]; i++;
    if (!next) { if (o.loop) { i = 0; cancel = sch(step, 33 / speed); return; } set("stopped"); return; }
    const dt = Number.isFinite(t0) && Number.isFinite(Number(next.timestamp)) ? Math.max(0, (Number(next.timestamp) - t0) / 1000) : 33; cancel = sch(step, dt / speed); };
  set("running"); step();
  return { stop() { cancel(); src.setAll([]); if (status === "running") set("stopped"); }, status: () => status };
}

/** A synthetic right hand over the sensor for CI: `bend` 0..1 curls the four fingers. JSON v6 shape (hands + pointables with bases). */
export function mockLeapFrame(t = 0, bend = 0): unknown {
  const bases = [ID3, ID3, ID3, ID3]; const pointables: unknown[] = []; const xs = [-30, -20, 0, 20, 35]; // thumb..pinky offsets across the palm (mm)
  for (let ty = 0; ty < 5; ty++) { const x = xs[ty], L = ty === 0 ? [0, 38, 30, 22] : [0, 45, 28, 20], a = bend * (ty === 0 ? 0.6 : 1.4); let y = 160, z = 0; const p: Vec3[] = [[x, y, z + 40]]; // carp
    for (let k = 1; k <= 4; k++) { const ang = a * (k - 1) * 0.5; y -= Math.sin(ang) * L[k > 3 ? 3 : k] * 0.6; z -= Math.cos(ang) * L[k > 3 ? 3 : k]; p.push([x + (ty === 0 ? -k * 5 : 0), y, z + 40]); }
    pointables.push({ id: 10 + ty, handId: 1, type: ty, carpPosition: p[0], mcpPosition: p[1], pipPosition: p[2], dipPosition: p[3], btipPosition: p[4], tipPosition: p[4], bases }); }
  return { id: Math.round(t * 1000), timestamp: Math.round(t * 1e6), hands: [{ id: 1, type: "right", palmPosition: [0, 160, 40], basis: ID3, confidence: 1 }], pointables };
}
