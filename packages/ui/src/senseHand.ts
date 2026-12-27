// Webcam hand input for any app: the camera feeds a MediaPipe Hand Landmarker that runs in the page (the picture never leaves the device),
// and the hand comes out as plain numbers (x, y in 0..1 with y down, openness, pinch, present) through the node `sense.hand`. App-neutral.
// Nothing starts by itself: a person presses Start. Every failure (no camera, permission refused, module or model missing) ends in a status
// string; nothing throws, and the node reports "no hand". The MediaPipe files are not bundled: the app gives their URLs (`handAssets`).
import { handFeatures, NO_HAND, type HandFeatures, type Landmark } from "../../analysis/src";
import type { NodeTypeDef, Plugin, PortDef } from "../../core/src";
import { acquireCamera, cameraQuality } from "./cameraStream";
import { cameraBody, type CameraBodySource } from "./cameraBody";
import { cameraBackdrop } from "./cameraBackdrop";
import { onNewPicture, startVision, type VisionAnswer, type VisionWorkerLike } from "./visionClient";

export type HandStatus = "idle" | "starting" | "running" | "no-camera" | "unavailable" | "no-model" | "stopped";
/** Which hand a reader wants: the person's `side`, or the stable slot number `index` (1 = the first hand seen; a hand keeps its slot while it stays in view). Nothing given: slot 1. */
export interface HandSel { side?: "left" | "right"; index?: number }
/** One hand found in a frame, as the tracker gives it. `side` is the person's own hand ("left" / "right") when the model says it. */
export interface HandSample { f: HandFeatures; world?: Landmark[] | null; image?: Landmark[] | null; side?: "left" | "right"; /** per-bone orientation, from trackers that give it (a depth sensor); the webcam tracker gives none */ bones?: HandBones | null }
/** A point in space, in millimetres. */
export type Vec3 = [number, number, number];
/** One bone: both end points (mm) and its basis (three unit axes: x, y, z of the bone, in the tracker's own axes). */
export interface BoneFrame { prev: Vec3; next: Vec3; basis: [Vec3, Vec3, Vec3] }
export type FingerName = "thumb" | "index" | "middle" | "ring" | "pinky";
export const FINGER_NAMES: FingerName[] = ["thumb", "index", "middle", "ring", "pinky"];
/** Per-bone orientation of a hand. `fingers[name]` has 4 bones in order metacarpal, proximal, intermediate, distal (a zero-length first bone for the thumb where the tracker has none). Axes: x to the person's right, y up, z toward the person (the tracker's own frame), units mm. */
export interface HandBones { fingers: Record<FingerName, BoneFrame[]>; palm?: { position: Vec3; basis: [Vec3, Vec3, Vec3] }; wrist?: Vec3 }
/** One hand now in view: its stable slot (1-based), the side, the numbers, the 21 points in the picture (x,y,x,y,… not mirrored, y down) and the 21 world points (x,y,z in metres). */
export interface HandView { slot: number; side: "left" | "right" | ""; f: HandFeatures; points: Float32Array; joints: Float32Array; bones: HandBones | null; /** when the picture was taken, seconds on the page's clock */ time: number }
export interface HandSource {
  /** One hand (the older form): the same as `setAll` with one sample, or none for null. */
  set(f: HandFeatures | null, world?: Landmark[] | null, image?: Landmark[] | null): void;
  /** All hands of the latest frame. Each keeps its slot by nearest-neighbour tracking, and its side until the detector has named the other one for a few pictures running. `taken` = when the picture was taken (seconds; default now). */
  setAll(hands: HandSample[], taken?: number): void;
  /** The selected hand's numbers (NO_HAND while it is not in view). Default: slot 1. */
  get(sel?: HandSel): HandFeatures;
  /** the 21 hand points in the picture, as x,y,x,y,… in 0..1 (not mirrored, y down); length 0 when no hand */ points(sel?: HandSel): Float32Array;
  /** MediaPipe worldLandmarks of the selected hand: 21 points x (x, y, z) in metres, flattened; length 0 when no hand */ joints(sel?: HandSel): Float32Array;
  /** Per-bone orientation of the selected hand, or null (no hand, or the tracker gives none). */ bones(sel?: HandSel): HandBones | null;
  /** Every hand in view now, in slot order. */ hands(): HandView[];
  /** How many hands are in view now. */ count(): number;
}
const flat = (lm: Landmark[] | null | undefined, n: number, pick: (p: Landmark) => number[]): Float32Array => lm && lm.length >= 21 ? Float32Array.from({ length: 21 * n }, (_, i) => pick(lm[(i / n) | 0])[i % n]) : new Float32Array(0);
/** Design values: pictures running before a hand's side may change, and how far (of the picture) it may have moved to be the same hand. */
const SIDE_AFTER = 8, SIDE_NEAR = 0.2;
/** Holds the latest hands between the camera loop (writes) and the nodes (read). A hand not refreshed for `staleSec` counts as gone. */
export function createHandSource(now: () => number = () => performance.now() / 1000, staleSec = 0.5, maxSlots = 8): HandSource {
  type Slot = { f: HandFeatures; t: number; time: number; side: "left" | "right" | ""; other: number; pts: Float32Array; world: Float32Array; bones: HandBones | null };
  const slots: (Slot | null)[] = Array.from({ length: maxSlots }, () => null);
  const fresh = (): { slot: number; s: Slot }[] => { const t = now(), r: { slot: number; s: Slot }[] = []; slots.forEach((s, i) => { if (s && t - s.t <= staleSec) r.push({ slot: i + 1, s }); else slots[i] = null; }); return r; };
  const pick = (sel?: HandSel) => { const l = fresh(); return sel?.side ? l.find((h) => h.s.side === sel.side) : l.find((h) => h.slot === (sel?.index ?? 1)); };
  const setAll = (hands: HandSample[], taken_?: number) => {
    const t = now(), live = fresh(), taken = new Set<number>(), used = new Set<number>(), pairs: { d: number; si: number; hi: number }[] = [];
    hands.forEach((h, hi) => live.forEach(({ slot, s }) => pairs.push({ d: Math.hypot(h.f.x - s.f.x, h.f.y - s.f.y), si: slot - 1, hi })));
    pairs.sort((x, y) => x.d - y.d); const assign = new Map<number, number>();
    for (const q of pairs) if (!taken.has(q.si) && !used.has(q.hi)) { taken.add(q.si); used.add(q.hi); assign.set(q.hi, q.si); }
    hands.forEach((h, hi) => { let si = assign.get(hi); if (si === undefined) { si = slots.findIndex((x, i) => !x && !taken.has(i)); if (si < 0) return; taken.add(si); }
      // the same hand cannot change its side: a different name counts only after SIDE_AFTER pictures, or when it is somewhere else (another hand)
      const was = assign.has(hi) ? slots[si] : null, near = !!was && Math.hypot(h.f.x - was.f.x, h.f.y - was.f.y) < SIDE_NEAR, other = near && was!.side && h.side && h.side !== was!.side ? was!.other + 1 : 0, side = other > 0 && other < SIDE_AFTER ? was!.side : h.side ?? "";
      slots[si] = { f: h.f, t, time: taken_ ?? t, side, other: other < SIDE_AFTER ? other : 0, pts: flat(h.image, 2, (p) => [p.x, p.y]), world: flat(h.world, 3, (p) => [p.x, p.y, p.z ?? 0]), bones: h.bones ?? null }; });
    slots.forEach((x, i) => { if (x && !taken.has(i)) slots[i] = null; });
  };
  return {
    setAll, set(f, w, im) { setAll(f && f.present ? [{ f, world: w, image: im }] : []); },
    get(sel) { return pick(sel)?.s.f ?? NO_HAND; }, joints(sel) { return pick(sel)?.s.world ?? new Float32Array(0); }, points(sel) { return pick(sel)?.s.pts ?? new Float32Array(0); }, bones(sel) { return pick(sel)?.s.bones ?? null; },
    hands() { return fresh().map(({ slot, s }) => ({ slot, side: s.side, f: s.f, points: s.pts, joints: s.world, bones: s.bones, time: s.time })); }, count() { return fresh().length; },
  };
}
export const handSource: HandSource = createHandSource();

export interface VideoLike { srcObject: unknown; readyState: number; play(): Promise<void> | void }
export interface LandmarkerLike { detectForVideo(video: unknown, timeMs: number): { landmarks?: Landmark[][]; worldLandmarks?: Landmark[][]; handedness?: { categoryName?: string }[][] }; close?(): void }
export interface VisionModule { FilesetResolver: { forVisionTasks(wasmBase: string): Promise<unknown> }; HandLandmarker: { createFromOptions(fileset: unknown, o: unknown): Promise<LandmarkerLike> }; /** finds the body (33 points); only needed when the body is asked for */ PoseLandmarker?: { createFromOptions(fileset: unknown, o: unknown): Promise<LandmarkerLike> } }
/** A camera stream; `release` (when given) lets go of the shared camera instead of stopping the tracks one by one. */
export type HandStream = { getTracks(): { stop(): void }[]; release?(): void };
export interface HandDeps { getStream(): Promise<HandStream>; loadModule(url: string): Promise<VisionModule>; schedule(cb: () => void): () => void; now(): number; /** the picture given to the detectors (default: the video itself) */ frame?(video: VideoLike): unknown; /** the worker the detectors run in; without it, or when it does not start, they run in the page */ worker?(): VisionWorkerLike; /** a copy of the video's picture now, to give to the worker */ grab?(video: VideoLike): Promise<ImageBitmap> }
export interface HandAssets { moduleUrl: string; wasmBase: string; modelUrl: string; /** the Selfie Segmenter model, for the blurred or plain backdrop */ personModelUrl?: string; /** the Pose Landmarker model, for apps that also ask for the body */ bodyModelUrl?: string }
/** The MediaPipe files sit next to the page: `mediapipe/vision_bundle.mjs`, `mediapipe/wasm/`, `models/hand_landmarker.task` (and `models/pose_landmarker_full.task` for the body). Full URLs (a relative import() would resolve against the script's folder). */
export const handAssets = (base: string): HandAssets => ({ moduleUrl: new URL("mediapipe/vision_bundle.mjs", base).href, wasmBase: new URL("mediapipe/wasm", base).href, modelUrl: new URL("models/hand_landmarker.task", base).href, bodyModelUrl: new URL("models/pose_landmarker_full.task", base).href, personModelUrl: new URL("models/selfie_segmenter.tflite", base).href });
/** The video's picture at its own size, as a canvas. A browser may keep a camera's full-size frame and only scale it when it is drawn; given the video itself, MediaPipe then reads a corner of the big frame and every point lands off the hand (seen in Chromium with a 960×720 camera asked for 640×480). */
const pictureOf = () => { let c: HTMLCanvasElement | null = null; return (video: VideoLike): unknown => { const v = video as unknown as HTMLVideoElement; if (typeof document === "undefined" || !v.videoWidth) return video;
  c ??= document.createElement("canvas"); if (c.width !== v.videoWidth || c.height !== v.videoHeight) { c.width = v.videoWidth; c.height = v.videoHeight; } const g = c.getContext("2d"); if (!g) return video; g.drawImage(v, 0, 0, c.width, c.height); return c; }; };
export const browserHandDeps = (deviceId = ""): HandDeps => ({
  getStream: async () => { if (!navigator.mediaDevices?.getUserMedia) throw new Error("camera API not available"); const l = await acquireCamera(deviceId); return Object.assign(l.stream, { release: l.release }); },
  loadModule: (url) => import(/* @vite-ignore */ url) as Promise<VisionModule>,
  // a timer, not requestAnimationFrame: the detector must not run at the page's drawing rate (a busy 3D view or a covered window slows requestAnimationFrame, and the hand then looks lost)
  schedule: (cb) => { const id = setTimeout(cb, 8); return () => clearTimeout(id); },
  now: () => performance.now(),
  frame: pictureOf(),
  worker: () => new Worker(new URL("./visionWorker.ts", import.meta.url), { type: "module" }) as unknown as VisionWorkerLike,
  grab: (() => { const draw = pictureOf(); return (v: VideoLike) => createImageBitmap(draw(v) as ImageBitmapSource); })(),
});
/** One line per stage in the console ("[hand] …"), so a failure on a real machine can be read from the developer tools or the log. */
export const handLog = (m: string, e?: unknown): void => { try { (e === undefined ? console.info : console.warn)(`[hand] ${m}${e === undefined ? "" : ": " + String((e as Error)?.message ?? e)}`); } catch { /* ignore */ } };
/** The body detector next to the hands: off, loading, running, or its model file (or this MediaPipe build's support) is missing. */
export type CameraBodyStatus = "off" | "starting" | "running" | "no-model";
export interface HandStats { /** frames given to the detector per second */ fps: number; /** detector time per frame, ms */ ms: number; /** share of the last frames in which a hand was found, 0..1 */ seen: number; frames: number }
export interface HandTrackerOpts extends HandAssets { video: VideoLike; /** camera to use ("" = the browser's default) */ deviceId?: string; source?: HandSource; mirror?: boolean; /** MediaPipe names the side as if the picture were mirrored (its docs: "if not, swap the handedness"). true = swap (what the MediaPipe docs say for an unmirrored picture); false (default) = use the name as it is. Real use showed the swapped names reversed, so the default is no swap. */ swapSides?: boolean; /** most hands to look for at once (1..8, default 1) */ maxHands?: number; /** Also find the body? Asked at every frame, so it can be switched while the camera runs; the body model loads the first time it is true. */ body?(): boolean; bodyOut?: CameraBodySource; onBody?(s: CameraBodyStatus): void; /** try the GPU for the detector first (falls back to the CPU) */ gpu?: boolean; /** each picture the hands were looked for in, with the backdrop asked for (`setCameraBackdrop`); the receiver closes it. Null = the detectors run in the page and give no pictures */ onPicture?(p: ImageBitmap | null): void; /** the person finder for the backdrop */ onPerson?(s: CameraBodyStatus): void; onStatus?(s: HandStatus, detail?: string): void; onStats?(st: HandStats): void; deps?: Partial<HandDeps> }

/** The person's side from the model's name: as it is by default; swapped when `swapSides` is on. */
export const sideOf = (name: string | undefined, swap = false): { side?: "left" | "right" } => (name === "Left" || name === "Right" ? { side: (name === "Left") !== swap ? "left" : "right" } : {});
/** Start the webcam and the hand tracker. Never throws; the result's `stop()` releases the camera. */
export async function startHandTracker(o: HandTrackerOpts): Promise<{ stop(): void; status(): HandStatus }> {
  const d: HandDeps = { ...browserHandDeps(o.deviceId ?? ""), ...o.deps }, src = o.source ?? handSource, bodyOut = o.bodyOut ?? cameraBody;
  let status: HandStatus = "idle", stopped = false, cancel = () => {}, tracks: { stop(): void }[] = [], lease: HandStream | null = null, lm: LandmarkerLike | null = null, body: LandmarkerLike | null = null, bodyState: CameraBodyStatus = "off", loadBody: (() => Promise<LandmarkerLike>) | null = null, bodyLoading = false, turn = 0, usingGpu = false, toCpu: (() => Promise<void>) | null = null, errRun = 0;
  const set = (s: HandStatus, detail?: string) => { status = s; o.onStatus?.(s, detail); };
  const setBody = (s: CameraBodyStatus) => { if (s !== bodyState) { bodyState = s; o.onBody?.(s); } };
  const release = () => { if (lease?.release) lease.release(); else tracks.forEach((t) => t.stop()); tracks = []; lease = null; };
  const stop = () => { stopped = true; cancel(); release(); try { lm?.close?.(); } catch { /* ignore */ } lm = null; try { body?.close?.(); } catch { /* ignore */ } body = null; if (o.body) { bodyOut.set(null); setBody("off"); } src.set(null); if (status === "running" || status === "starting") set("stopped"); };
  set("starting"); handLog(`start (camera ${o.deviceId || "default"}, module ${o.moduleUrl})`);
  let stream: HandStream;
  try { stream = await d.getStream(); } catch (e) { handLog("camera failed", e); set("no-camera", String(e)); return { stop, status: () => status }; }
  lease = stream; tracks = stream.getTracks(); handLog(`camera open (${tracks.length} track)`);
  const hands = Math.min(8, Math.max(1, Math.round(o.maxHands ?? 1)));
  const show = (landmarks: Landmark[][], world: Landmark[][], sides: (string | undefined)[], taken?: number) => src.setAll(landmarks.map((l, i): HandSample => ({ f: handFeatures(l, o.mirror ?? true), world: world[i] ?? null, image: l, ...sideOf(sides[i], o.swapSides ?? false) })).filter((h) => h.f.present), taken);
  // The detectors run in a worker of their own where there is one: a picture takes tens of milliseconds, and in the page every one of them would hold up the drawing.
  if (d.worker && d.grab) try {
    const w = await startVision(d.worker, { moduleUrl: o.moduleUrl, wasmBase: o.wasmBase, modelUrl: o.modelUrl, bodyModelUrl: o.bodyModelUrl, personModelUrl: o.personModelUrl, hands, gpu: !!o.gpu });
    if (stopped) { w.terminate(); return { stop, status: () => status }; }
    handLog(`detectors ready in their own worker${o.gpu ? " (GPU asked for)" : ""}`); o.video.srcObject = stream; try { await o.video.play(); } catch { /* autoplay refused: frames just do not arrive */ }
    let id = 0, busy = 0, sentAt = 0, next: number | null = null, asked = { body: false, person: false }, said = new Set<string>(), n = 0, sum = 0, from = d.now(), last30: number[] = [], bodyIs: CameraBodyStatus = "starting";
    const taken = new Map<number, number>(), grab = d.grab;
    const send = async () => { if (stopped || busy || next === null || o.video.readyState < 2) return; const at = next, me = ++id; next = null; busy = me; sentAt = d.now(); taken.set(me, at);
      asked.body = o.body?.() ?? false; const backdrop = cameraBackdrop(); if (!asked.body && bodyState !== "off") { bodyOut.set(null); setBody("off"); } else if (asked.body) setBody(bodyIs); if ((backdrop.mode !== "none") !== asked.person) { asked.person = !asked.person; if (!asked.person) o.onPerson?.("off"); else o.onPerson?.(personIs); }
      try { const picture = await grab(o.video); if (stopped) { picture.close(); return; } w.postMessage({ type: "look", id: me, t: sentAt, picture, body: asked.body, backdrop }, [picture]); } catch (e) { taken.delete(me); busy = 0; trouble(String(e)); } };
    let personIs: CameraBodyStatus = "starting"; const trouble = (m: string) => { if (!said.has(m)) { said.add(m); handLog("detection error", m); } };
    w.onmessage = ({ data: m }: { data: VisionAnswer }) => { if (stopped) { if (m.type === "hands") m.picture?.close(); return; }
      if (m.type === "hands") { show(m.landmarks, m.world, m.sides, (taken.get(m.id) ?? d.now()) / 1000); o.onPicture?.(m.picture); n++; sum += m.ms; last30.push(m.landmarks.length ? 1 : 0); if (last30.length > 30) last30.shift();
        const t = d.now(); if (t - from >= 1000) { o.onStats?.({ fps: Math.round((n * 1000) / (t - from)), ms: Math.round(sum / n), seen: last30.reduce((a, b) => a + b, 0) / last30.length, frames: n }); n = 0; sum = 0; from = t; } }
      else if (m.type === "body") { if (asked.body) bodyOut.set(m.landmarks, m.world, (taken.get(m.id) ?? d.now()) / 1000); }
      else if (m.type === "part") { if (m.part === "body") { bodyIs = m.state; if (asked.body) setBody(m.state); } else { personIs = m.state; if (asked.person) o.onPerson?.(m.state); } if (m.state !== "starting") handLog(`${m.part} finder ${m.state}`, m.detail); }
      else if (m.type === "trouble") trouble(m.detail);
      else if (m.type === "done") { taken.delete(m.id); if (m.id === busy) { busy = 0; void send(); } } };
    w.onerror = (e) => { trouble(String((e as { message?: string })?.message ?? e)); busy = 0; };   // an answer that will not come must not stop the next picture
    const offPictures = onNewPicture(o.video as never, (at) => { next = at; void send(); }, d.now);
    cancel = () => { offPictures(); w.terminate(); o.onPicture?.(null); o.onPerson?.("off"); }; set("running"); return { stop, status: () => status };
  } catch (e) { handLog("no worker for the detectors; they run in the page", e); if (stopped) return { stop, status: () => status }; }
  o.onPicture?.(null);
  try {
    const mod = await d.loadModule(o.moduleUrl); handLog("MediaPipe module loaded"); const fileset = await mod.FilesetResolver.forVisionTasks(o.wasmBase); handLog(`wasm ready (${o.wasmBase})`);
    const opts = (delegate: "CPU" | "GPU") => ({ baseOptions: { modelAssetPath: o.modelUrl, delegate }, runningMode: "VIDEO", numHands: hands });
    loadBody = async () => {
      if (!mod.PoseLandmarker || !o.bodyModelUrl) throw new Error("no body model");
      const make = (delegate: "CPU" | "GPU") => mod.PoseLandmarker!.createFromOptions(fileset, { baseOptions: { modelAssetPath: o.bodyModelUrl, delegate }, runningMode: "VIDEO", numPoses: 1 });
      if (o.gpu) { try { return await make("GPU"); } catch (g) { handLog("GPU body detector not available, using the CPU", g); } } return make("CPU");
    };
    toCpu = async () => { const nl = await mod.HandLandmarker.createFromOptions(fileset, opts("CPU")); try { lm?.close?.(); } catch { /* ignore */ } lm = nl; usingGpu = false; handLog("detector switched to the CPU"); };
    try { try { lm = o.gpu ? await mod.HandLandmarker.createFromOptions(fileset, opts("GPU")) : null; if (lm) { usingGpu = true; handLog("detector on the GPU"); } } catch (g) { lm = null; handLog("GPU detector not available, using the CPU", g); } if (!lm) lm = await mod.HandLandmarker.createFromOptions(fileset, opts("CPU")); }
    catch (e) { handLog(`model failed (${o.modelUrl})`, e); release(); set("no-model", String(e)); return { stop, status: () => status }; }
  } catch (e) { handLog(`module or wasm failed (${o.moduleUrl})`, e); release(); set("unavailable", String(e)); return { stop, status: () => status }; }
  o.video.srcObject = stream; try { await o.video.play(); } catch { /* autoplay refused: frames just do not arrive */ }
  handLog("model ready; detecting"); set("running");
  let frames = 0, seen = 0, ms = 0, t0 = d.now(), firstFrame = false, firstHand = false, lastErr = "", win: number[] = [];
  // The body changes slowly beside the hands, so it takes every second frame; its failure never stops the hands.
  const bodyStep = (pic: unknown) => {
    const want = o.body?.() ?? false;
    if (!want) { if (bodyState !== "off") { bodyOut.set(null); setBody("off"); } return; }
    if (!body) {
      if (!bodyLoading && bodyState !== "no-model" && loadBody) { bodyLoading = true;
        loadBody().then((b) => { bodyLoading = false; if (stopped) { try { b.close?.(); } catch { /* ignore */ } return; } body = b; handLog("body model ready"); }, (e) => { bodyLoading = false; if (!stopped) { handLog(`body model failed (${o.bodyModelUrl})`, e); setBody("no-model"); } }); }
      if (bodyLoading) setBody("starting"); return;
    }
    setBody("running"); if (turn++ % 2) return;
    try { const r = body.detectForVideo(pic, d.now()); bodyOut.set(r.landmarks?.[0] ?? null, r.worldLandmarks?.[0] ?? null); } catch (e) { bodyOut.set(null); const m = String((e as Error)?.message ?? e); if (m !== lastErr) { lastErr = m; handLog("body detection error", e); } }
  };
  let pictureAt: number | undefined;
  const loop = () => {
    if (stopped || !lm) return; let pic: unknown = o.video;
    // the same picture is not looked at twice
    const at = (o.video as { currentTime?: number }).currentTime; if (at !== undefined && at === pictureAt) { cancel = d.schedule(loop); return; } pictureAt = at;
    try {
      if (o.video.readyState >= 2) {
        if (!firstFrame) { firstFrame = true; handLog("first video frame reaches the detector"); }
        pic = d.frame?.(o.video) ?? o.video; const a = d.now(), r = lm.detectForVideo(pic, a), hit = !!r.landmarks?.[0]; ms = ms * 0.8 + (d.now() - a) * 0.2; frames++; win.push(hit ? 1 : 0); if (win.length > 30) win.shift(); seen = win.reduce((x, y) => x + y, 0) / win.length;
        if (hit && !firstHand) { firstHand = true; const nm = r.handedness?.[0]?.[0]?.categoryName; handLog(`first hand found (model says ${nm ?? "?"}; ${nm ? `treated as the person's ${sideOf(nm, o.swapSides ?? false).side}` : "no side"})`); }
        // MediaPipe names the side as if the picture were mirrored; the camera picture here is not, so the person's own hand is the other name.
        errRun = 0; show(r.landmarks ?? [], r.worldLandmarks ?? [], (r.handedness ?? []).map((h) => h[0]?.categoryName));
        const t = d.now(); if (t - t0 >= 1000) { o.onStats?.({ fps: Math.round((frames * 1000) / (t - t0)), ms: Math.round(ms), seen, frames }); frames = 0; t0 = t; }
      }
    } catch (e) { src.set(null); if (usingGpu && ++errRun >= 3 && toCpu) { const f = toCpu; toCpu = null; void f().catch((x) => handLog("CPU detector failed", x)); } const m = String((e as Error)?.message ?? e); if (m !== lastErr) { lastErr = m; handLog("detection error", e); } }
    if (o.video.readyState >= 2) bodyStep(pic);
    cancel = d.schedule(loop);
  };
  cancel = d.schedule(loop);
  return { stop, status: () => status };
}

const out = (name: string): PortDef => ({ name, type: "bundle", default: new Float32Array(0) });
const one = (v: number) => Float32Array.of(v);
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** Node `sense.hand`: one hand picked by `side` (0 any, 1 the person's left, 2 right) or, with side 0, by `index` (slot 1, 2, …; a hand keeps its slot while in view). Use one node per hand for two hands. `count` = hands in view. Output: (x, y in 0..1, y down; openness, pinch 0..1; present 0/1). `smooth` 0..0.95 low-passes x / y / openness / pinch (0 = raw). No hand: present = 0 and the others hold their last value. */
export function createHandNode(src: HandSource = handSource): NodeTypeDef {
  return {
    type: "sense.hand", category: "Input/Camera", tags: ["input", "camera", "hand"], timeDependent: true,
    params: [{ name: "smooth", default: 0.5, min: 0, max: 0.95, group: "Input" }, { name: "side", default: 0, min: 0, max: 2, group: "Hand" }, { name: "index", default: 1, min: 1, max: 8, group: "Hand" }],
    inputs: () => [], outputs: () => [out("x"), out("y"), out("openness"), out("pinch"), out("present"), out("joints"), out("count")],
    help: { summary: "Where the hand is in the webcam picture (x, y in 0..1, y down), how open it is, the thumb-index pinch, and whether a hand is seen.", ports: { x: "0..1, left to right (mirrored: like a mirror)", y: "0..1, top to bottom", openness: "0 fist .. 1 open hand", pinch: "0 apart .. 1 touching", present: "1 while a hand is seen", count: "how many hands are in view now (the camera looks for as many as its Hands setting)", joints: "21 hand points (MediaPipe worldLandmarks, metres, hand-centred) as x,y,z,x,y,z,…; empty while no hand" } },
    evaluate(c) {
      const side = Math.round(Number(c.params.side ?? 0)), sel: HandSel = side === 1 ? { side: "left" } : side === 2 ? { side: "right" } : { index: Math.max(1, Math.round(Number(c.params.index ?? 1))) };
      const h = src.get(sel), s = clamp01(Number(c.params.smooth ?? 0.5)), st = c.state as { x?: number; y?: number; o?: number; p?: number };
      if (h.present) { const mix = (prev: number | undefined, v: number) => (prev === undefined ? v : prev + (v - prev) * (1 - s)); st.x = mix(st.x, h.x); st.y = mix(st.y, h.y); st.o = mix(st.o, h.openness); st.p = mix(st.p, h.pinch); }
      c.outputs.x = one(st.x ?? 0.5); c.outputs.y = one(st.y ?? 0.5); c.outputs.openness = one(st.o ?? 0); c.outputs.pinch = one(st.p ?? 0); c.outputs.present = one(h.present); c.outputs.joints = src.joints(sel); c.outputs.count = one(src.count());
    },
  };
}

// ---- the shared hand camera: one state for the panel, the app's status display and the device choice ----
export interface HandCameraState { status: HandStatus; detail: string; /** detector speed and hit rate, refreshed about once a second while running */ stats: HandStats; /** chosen camera ("" = default); kept across restarts of the app */ deviceId: string; /** most hands to look for at once, 1..8; kept across restarts */ maxHands: number; /** the body detector (see `setHandBody`) */ body: CameraBodyStatus; /** the person finder for the backdrop: "off" while no backdrop is asked for; "no-model" also when the detectors run in the page, where there is no backdrop */ person: CameraBodyStatus; /** swap the model's Left / Right (default false; see `HandTrackerOpts.swapSides`); kept across restarts */ swapSides: boolean }
const hkey = "nodebase.sense.hand";
const savedRaw = (): { deviceId?: string; maxHands?: number; swapSides?: boolean } => { try { return typeof window === "undefined" ? {} : JSON.parse(window.localStorage.getItem(hkey) ?? "{}"); } catch { return {}; } };
const saveHand = () => { try { window.localStorage.setItem(hkey, JSON.stringify({ deviceId: hs.deviceId, maxHands: hs.maxHands, swapSides: hs.swapSides })); } catch { /* ignore */ } };
const NO_STATS: HandStats = { fps: 0, ms: 0, seen: 0, frames: 0 };
const hs: HandCameraState = { status: "idle", detail: "", stats: NO_STATS, body: "off", person: "off", deviceId: String(savedRaw().deviceId ?? ""), swapSides: savedRaw().swapSides === true, maxHands: Math.min(8, Math.max(1, Math.round(Number(savedRaw().maxHands ?? 2)))) };
let hver = 0; const hsubs = new Set<() => void>(); const hemit = () => { hver++; hsubs.forEach((f) => f()); };
let wantBody = false;
/** Also look for the body (shoulders, elbows, wrists, …; read it from `cameraBody`) while the hand camera runs. No restart: the camera stays open. Costs time per frame, so ask only while it is used. */
export function setHandBody(on: boolean): void { wantBody = on; }
let liveGen = 0, live: { stop(): void } | null = null, liveArgs: { video: VideoLike; assets: HandAssets; deps?: Partial<HandDeps> } | null = null;
/** The video element the running hand camera reads (null while off). */
export const handCameraVideo = (): VideoLike | null => (live && liveArgs ? liveArgs.video : null);
let picture: ImageBitmap | null = null, fromWorker = false;
/** The picture to show, of the running hand camera: the one the hands of this moment were found in, so points drawn on it sit on the hand, and with the backdrop asked for
 *  (`setCameraBackdrop`). Null = none now; while a backdrop is asked for and not ready, never the bare picture. A bitmap is replaced (and closed) by the next one: draw it at once, do not keep it. */
export const handCameraPicture = (): ImageBitmap | HTMLVideoElement | null => (fromWorker ? picture : cameraBackdrop().mode === "none" ? (handCameraVideo() as HTMLVideoElement | null) : null);
const setPicture = (p: ImageBitmap | null) => { picture?.close(); picture = p; };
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
  const t = await startHandTracker({ video, ...assets, deviceId: hs.deviceId, maxHands: hs.maxHands, swapSides: hs.swapSides, gpu: cameraQuality() === "high", deps, body: () => wantBody, onPicture: (p) => { if (!current()) { p?.close(); return; } if (p) fromWorker = true; setPicture(p); }, onPerson: (b) => { if (current()) { hs.person = b; hemit(); } }, onBody: (b) => { if (current() || b === "off") { hs.body = b; hemit(); } }, onStatus: (st, detail) => { if (current()) { hs.status = st; hs.detail = detail ?? ""; if (st !== "running") hs.stats = NO_STATS; hemit(); } }, onStats: (x) => { if (current()) { hs.stats = x; hemit(); } } });
  if (current() && live === mine) live = t; else t.stop();
}
export function stopHandCamera(): void { liveGen++; const l = live; live = null; l?.stop(); setPicture(null); fromWorker = false; hs.person = "off"; hs.stats = NO_STATS; if (hs.status === "running" || hs.status === "starting") { hs.status = "stopped"; hemit(); } }
/** Choose the camera ("" = default). The choice is kept; a running hand camera restarts on the new one without leaving the page. */
export function setHandDevice(id: string): void {
  hs.deviceId = id; saveHand();
  const a = liveArgs, running = hs.status === "running" || hs.status === "starting"; hemit();
  if (a && running) void startHandCamera(a.video, a.assets, a.deps);
}

/** The bones of the hand model (MediaPipe's 21 points), pairs of point numbers, for drawing the hand over the picture. */
export const HAND_BONES: [number, number][] = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];

/** Swap the model's Left / Right (default off: the names are used as they are). Turn it on if the person's left hand is shown as right. A running hand camera restarts. */
export function setHandSwapSides(on: boolean): void {
  hs.swapSides = on; saveHand(); const a = liveArgs, running = hs.status === "running" || hs.status === "starting"; hemit();
  if (a && running) void startHandCamera(a.video, a.assets, a.deps);
}
/** How many hands to look for at once (1..8; kept). More hands cost more time per frame. A running hand camera restarts with the new number. */
export function setHandMax(n: number): void {
  hs.maxHands = Math.min(8, Math.max(1, Math.round(n))); saveHand();
  const a = liveArgs, running = hs.status === "running" || hs.status === "starting"; hemit();
  if (a && running) void startHandCamera(a.video, a.assets, a.deps);
}

/** Restart a running hand camera now (same camera, same assets), e.g. after the camera quality changed. Does nothing while it is off. */
export async function restartHandCamera(): Promise<void> { const a = liveArgs, running = hs.status === "running" || hs.status === "starting"; if (a && running) await startHandCamera(a.video, a.assets, a.deps); }
