// Webcam hand input for any app: the camera feeds a MediaPipe Hand Landmarker that runs in the page (the picture never leaves the device),
// and the hand comes out as plain numbers (x, y in 0..1 with y down, openness, pinch, present) through the node `sense.hand`. App-neutral.
// Nothing starts by itself: a person presses Start. Every failure (no camera, permission refused, module or model missing) ends in a status
// string; nothing throws, and the node reports "no hand". The MediaPipe files are not bundled: the app gives their URLs (`handAssets`).
import { handFeatures, NO_HAND, type HandFeatures, type Landmark } from "../../analysis/src";
import type { NodeTypeDef, Plugin, PortDef } from "../../core/src";
import { acquireCamera } from "./cameraStream";

export type HandStatus = "idle" | "starting" | "running" | "no-camera" | "unavailable" | "no-model" | "stopped";
export interface HandSource { set(f: HandFeatures | null, world?: Landmark[] | null, image?: Landmark[] | null): void; get(): HandFeatures; /** the 21 hand points in the picture, as x,y,x,y,… in 0..1 (not mirrored, y down); length 0 when no hand */ points(): Float32Array; /** MediaPipe worldLandmarks of the latest hand: 21 points x (x, y, z) in metres, flattened; length 0 when no hand */ joints(): Float32Array }
/** Holds the latest hand between the camera loop (writes) and the node (reads). A sample older than `staleSec` counts as "no hand". */
export function createHandSource(now: () => number = () => performance.now() / 1000, staleSec = 0.5): HandSource {
  let last: (HandFeatures & { t: number }) | null = null, world = new Float32Array(0), pts = new Float32Array(0);
  const fresh = () => !!last && now() - last.t <= staleSec;
  return {
    set(f, w, im) { last = f && f.present ? { ...f, t: now() } : null; pts = last && im && im.length >= 21 ? Float32Array.from({ length: 42 }, (_, i) => (i % 2 ? im[(i / 2) | 0].y : im[(i / 2) | 0].x)) : new Float32Array(0); world = last && w && w.length >= 21 ? Float32Array.from({ length: 63 }, (_, i) => { const p = w[(i / 3) | 0]; return [p.x, p.y, p.z ?? 0][i % 3]; }) : new Float32Array(0); },
    get() { return last && fresh() ? last : NO_HAND; }, joints() { return fresh() ? world : new Float32Array(0); }, points() { return fresh() ? pts : new Float32Array(0); },
  };
}
export const handSource: HandSource = createHandSource();

export interface VideoLike { srcObject: unknown; readyState: number; play(): Promise<void> | void }
export interface LandmarkerLike { detectForVideo(video: unknown, timeMs: number): { landmarks?: Landmark[][]; worldLandmarks?: Landmark[][] }; close?(): void }
export interface VisionModule { FilesetResolver: { forVisionTasks(wasmBase: string): Promise<unknown> }; HandLandmarker: { createFromOptions(fileset: unknown, o: unknown): Promise<LandmarkerLike> } }
/** A camera stream; `release` (when given) lets go of the shared camera instead of stopping the tracks one by one. */
export type HandStream = { getTracks(): { stop(): void }[]; release?(): void };
export interface HandDeps { getStream(): Promise<HandStream>; loadModule(url: string): Promise<VisionModule>; schedule(cb: () => void): () => void; now(): number }
export interface HandAssets { moduleUrl: string; wasmBase: string; modelUrl: string }
/** The MediaPipe files sit next to the page: `mediapipe/vision_bundle.mjs`, `mediapipe/wasm/`, `models/hand_landmarker.task`. Full URLs (a relative import() would resolve against the script's folder). */
export const handAssets = (base: string): HandAssets => ({ moduleUrl: new URL("mediapipe/vision_bundle.mjs", base).href, wasmBase: new URL("mediapipe/wasm", base).href, modelUrl: new URL("models/hand_landmarker.task", base).href });
export const browserHandDeps = (deviceId = ""): HandDeps => ({
  getStream: async () => { if (!navigator.mediaDevices?.getUserMedia) throw new Error("camera API not available"); const l = await acquireCamera(deviceId); return Object.assign(l.stream, { release: l.release }); },
  loadModule: (url) => import(/* @vite-ignore */ url) as Promise<VisionModule>,
  // a timer, not requestAnimationFrame: the detector must not run at the page's drawing rate (a busy 3D view or a covered window slows requestAnimationFrame, and the hand then looks lost)
  schedule: (cb) => { const id = setTimeout(cb, 8); return () => clearTimeout(id); },
  now: () => performance.now(),
});
/** One line per stage in the console ("[hand] …"), so a failure on a real machine can be read from the developer tools or the log. */
export const handLog = (m: string, e?: unknown): void => { try { (e === undefined ? console.info : console.warn)(`[hand] ${m}${e === undefined ? "" : ": " + String((e as Error)?.message ?? e)}`); } catch { /* ignore */ } };
export interface HandStats { /** frames given to the detector per second */ fps: number; /** detector time per frame, ms */ ms: number; /** share of the last frames in which a hand was found, 0..1 */ seen: number; frames: number }
export interface HandTrackerOpts extends HandAssets { video: VideoLike; /** camera to use ("" = the browser's default) */ deviceId?: string; source?: HandSource; mirror?: boolean; onStatus?(s: HandStatus, detail?: string): void; onStats?(st: HandStats): void; deps?: Partial<HandDeps> }

/** Start the webcam and the hand tracker. Never throws; the result's `stop()` releases the camera. */
export async function startHandTracker(o: HandTrackerOpts): Promise<{ stop(): void; status(): HandStatus }> {
  const d: HandDeps = { ...browserHandDeps(o.deviceId ?? ""), ...o.deps }, src = o.source ?? handSource;
  let status: HandStatus = "idle", stopped = false, cancel = () => {}, tracks: { stop(): void }[] = [], lease: HandStream | null = null, lm: LandmarkerLike | null = null;
  const set = (s: HandStatus, detail?: string) => { status = s; o.onStatus?.(s, detail); };
  const release = () => { if (lease?.release) lease.release(); else tracks.forEach((t) => t.stop()); tracks = []; lease = null; };
  const stop = () => { stopped = true; cancel(); release(); try { lm?.close?.(); } catch { /* ignore */ } lm = null; src.set(null); if (status === "running" || status === "starting") set("stopped"); };
  set("starting"); handLog(`start (camera ${o.deviceId || "default"}, module ${o.moduleUrl})`);
  let stream: HandStream;
  try { stream = await d.getStream(); } catch (e) { handLog("camera failed", e); set("no-camera", String(e)); return { stop, status: () => status }; }
  lease = stream; tracks = stream.getTracks(); handLog(`camera open (${tracks.length} track)`);
  try {
    const mod = await d.loadModule(o.moduleUrl); handLog("MediaPipe module loaded"); const fileset = await mod.FilesetResolver.forVisionTasks(o.wasmBase); handLog(`wasm ready (${o.wasmBase})`);
    try { lm = await mod.HandLandmarker.createFromOptions(fileset, { baseOptions: { modelAssetPath: o.modelUrl }, runningMode: "VIDEO", numHands: 1 }); }
    catch (e) { handLog(`model failed (${o.modelUrl})`, e); release(); set("no-model", String(e)); return { stop, status: () => status }; }
  } catch (e) { handLog(`module or wasm failed (${o.moduleUrl})`, e); release(); set("unavailable", String(e)); return { stop, status: () => status }; }
  o.video.srcObject = stream; try { await o.video.play(); } catch { /* autoplay refused: frames just do not arrive */ }
  handLog("model ready; detecting"); set("running");
  let frames = 0, seen = 0, ms = 0, t0 = d.now(), firstFrame = false, firstHand = false, lastErr = "", win: number[] = [];
  const loop = () => {
    if (stopped || !lm) return;
    try {
      if (o.video.readyState >= 2) {
        if (!firstFrame) { firstFrame = true; handLog("first video frame reaches the detector"); }
        const a = d.now(), r = lm.detectForVideo(o.video, a), hit = !!r.landmarks?.[0]; ms = ms * 0.8 + (d.now() - a) * 0.2; frames++; win.push(hit ? 1 : 0); if (win.length > 30) win.shift(); seen = win.reduce((x, y) => x + y, 0) / win.length;
        if (hit && !firstHand) { firstHand = true; handLog("first hand found"); }
        src.set(hit ? handFeatures(r.landmarks![0], o.mirror ?? true) : null, r.worldLandmarks?.[0] ?? null, hit ? r.landmarks![0] : null);
        const t = d.now(); if (t - t0 >= 1000) { o.onStats?.({ fps: Math.round((frames * 1000) / (t - t0)), ms: Math.round(ms), seen, frames }); frames = 0; t0 = t; }
      }
    } catch (e) { src.set(null); const m = String((e as Error)?.message ?? e); if (m !== lastErr) { lastErr = m; handLog("detection error", e); } }
    cancel = d.schedule(loop);
  };
  cancel = d.schedule(loop);
  return { stop, status: () => status };
}

const out = (name: string): PortDef => ({ name, type: "bundle", default: new Float32Array(0) });
const one = (v: number) => Float32Array.of(v);
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** Node `sense.hand`: the latest hand (x, y in 0..1, y down; openness, pinch 0..1; present 0/1). `smooth` 0..0.95 low-passes x / y / openness / pinch (0 = raw). No hand: present = 0 and the others hold their last value. */
export function createHandNode(src: HandSource = handSource): NodeTypeDef {
  return {
    type: "sense.hand", category: "Input/Camera", tags: ["input", "camera", "hand"], timeDependent: true,
    params: [{ name: "smooth", default: 0.5, min: 0, max: 0.95, group: "Input" }],
    inputs: () => [], outputs: () => [out("x"), out("y"), out("openness"), out("pinch"), out("present"), out("joints")],
    help: { summary: "Where the hand is in the webcam picture (x, y in 0..1, y down), how open it is, the thumb-index pinch, and whether a hand is seen.", ports: { x: "0..1, left to right (mirrored: like a mirror)", y: "0..1, top to bottom", openness: "0 fist .. 1 open hand", pinch: "0 apart .. 1 touching", present: "1 while a hand is seen", joints: "21 hand points (MediaPipe worldLandmarks, metres, hand-centred) as x,y,z,x,y,z,…; empty while no hand" } },
    evaluate(c) {
      const h = src.get(), s = clamp01(Number(c.params.smooth ?? 0.5)), st = c.state as { x?: number; y?: number; o?: number; p?: number };
      if (h.present) { const mix = (prev: number | undefined, v: number) => (prev === undefined ? v : prev + (v - prev) * (1 - s)); st.x = mix(st.x, h.x); st.y = mix(st.y, h.y); st.o = mix(st.o, h.openness); st.p = mix(st.p, h.pinch); }
      c.outputs.x = one(st.x ?? 0.5); c.outputs.y = one(st.y ?? 0.5); c.outputs.openness = one(st.o ?? 0); c.outputs.pinch = one(st.p ?? 0); c.outputs.present = one(h.present); c.outputs.joints = src.joints();
    },
  };
}

// ---- the shared hand camera: one state for the panel, the app's status display and the device choice ----
export interface HandCameraState { status: HandStatus; detail: string; /** detector speed and hit rate, refreshed about once a second while running */ stats: HandStats; /** chosen camera ("" = default); kept across restarts of the app */ deviceId: string }
const hkey = "nodebase.sense.hand";
const savedHand = (): string => { try { return typeof window === "undefined" ? "" : String(JSON.parse(window.localStorage.getItem(hkey) ?? "{}").deviceId ?? ""); } catch { return ""; } };
const NO_STATS: HandStats = { fps: 0, ms: 0, seen: 0, frames: 0 };
const hs: HandCameraState = { status: "idle", detail: "", stats: NO_STATS, deviceId: savedHand() };
let hver = 0; const hsubs = new Set<() => void>(); const hemit = () => { hver++; hsubs.forEach((f) => f()); };
let liveGen = 0, live: { stop(): void } | null = null, liveArgs: { video: VideoLike; assets: HandAssets; deps?: Partial<HandDeps> } | null = null;
/** The video element the running hand camera reads (null while off). */
export const handCameraVideo = (): VideoLike | null => (live && liveArgs ? liveArgs.video : null);
export const handCameraState = (): HandCameraState => hs;
/** The hand camera's state: "idle" / "starting" / "running" / "stopped" or the reason it failed ("no-camera", "unavailable", "no-model"). */
export const handStatus = (): HandStatus => hs.status;
export const handCameraVersion = (): number => hver;
export const subscribeHandCamera = (f: () => void): (() => void) => { hsubs.add(f); return () => { hsubs.delete(f); }; };
/** Start the hand camera on `video` (a person pressed Start). Calling it while running restarts it. */
/** The picture element the detector reads. It lives in the page itself (out of sight), not in the panel: when the panel is not shown (another tab) a detached element stops delivering frames and the hand was lost. */
let keeper: HTMLVideoElement | null = null;
function keeperVideo(): HTMLVideoElement {
  if (keeper && keeper.isConnected) return keeper;
  const v = document.createElement("video"); v.muted = true; v.playsInline = true; v.setAttribute("aria-hidden", "true"); v.setAttribute("data-testid", "hand-detector-video");
  Object.assign(v.style, { position: "fixed", left: "0", top: "0", width: "0.125rem", height: "0.125rem", opacity: "0", pointerEvents: "none", zIndex: "-1" }); document.body.appendChild(v); keeper = v; return v;
}
export async function startHandCamera(video: VideoLike | null, assets: HandAssets, deps?: Partial<HandDeps>): Promise<void> {
  video = video ?? keeperVideo(); stopHandCamera(); liveArgs = { video, assets, deps };
  const mine = { stop() { /* set below */ } }; live = mine; const gen = ++liveGen; const current = () => gen === liveGen;
  const t = await startHandTracker({ video, ...assets, deviceId: hs.deviceId, deps, onStatus: (st, detail) => { if (current()) { hs.status = st; hs.detail = detail ?? ""; if (st !== "running") hs.stats = NO_STATS; hemit(); } }, onStats: (x) => { if (current()) { hs.stats = x; hemit(); } } });
  if (current() && live === mine) live = t; else t.stop();
}
export function stopHandCamera(): void { liveGen++; const l = live; live = null; l?.stop(); hs.stats = NO_STATS; if (hs.status === "running" || hs.status === "starting") { hs.status = "stopped"; hemit(); } }
/** Choose the camera ("" = default). The choice is kept; a running hand camera restarts on the new one without leaving the page. */
export function setHandDevice(id: string): void {
  hs.deviceId = id; try { window.localStorage.setItem(hkey, JSON.stringify({ deviceId: id })); } catch { /* ignore */ }
  const a = liveArgs, running = hs.status === "running" || hs.status === "starting"; hemit();
  if (a && running) void startHandCamera(a.video, a.assets, a.deps);
}

/** The bones of the hand model (MediaPipe's 21 points), pairs of point numbers, for drawing the hand over the picture. */
export const HAND_BONES: [number, number][] = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];
