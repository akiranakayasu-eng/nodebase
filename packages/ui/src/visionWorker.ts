// The detectors of the hand camera in a worker of their own, so that finding a hand (tens of milliseconds for every picture) never holds up the drawing of the page.
// In: one picture at a time. Out: the hands and the picture they were found in, then the body. Started and spoken to by visionClient.ts only. App-neutral.
import { createBackdropPainter } from "./cameraBackdrop";
import type { VisionAnswer, VisionAsk, VisionStart } from "./visionClient";

type Found = { landmarks?: unknown[]; worldLandmarks?: unknown[]; handedness?: { categoryName?: string }[][] };
interface Finder { detectForVideo(p: unknown, t: number): Found; close?(): void }
interface Segmenter { segmentForVideo(p: unknown, t: number): { confidenceMasks?: { width: number; height: number; getAsFloat32Array(): Float32Array }[]; close(): void }; close?(): void }
const me = globalThis as unknown as { postMessage(m: VisionAnswer, move?: Transferable[]): void; onmessage: ((e: { data: VisionStart | VisionAsk }) => void) | null; ModuleFactory?: unknown };
const say = (m: VisionAnswer, move: Transferable[] = []) => me.postMessage(m, move), text = (e: unknown) => String((e as Error)?.message ?? e);
let start: VisionStart, make: <T>(kind: string, model: string, more: object, gpu: boolean) => Promise<T>, hands: Finder | null = null, handsGpu = false, wrong = 0, turn = 0;
const paint = createBackdropPainter();
/** A detector that is loaded when it is first asked for. A missing model is told once and not asked for again. */
const later = <T,>(name: "body" | "person", kind: string, model: () => string | undefined, more: object) => { let it: T | null = null, state: "off" | "loading" | "ready" | "missing" = "off";
  return (): T | null => { if (state === "off") { state = "loading"; const url = model(); say({ type: "part", part: name, state: "starting" });
    (url ? make<T>(kind, url, more, start.gpu) : Promise.reject(new Error("no model file"))).then((d) => { it = d; state = "ready"; say({ type: "part", part: name, state: "running" }); }, (e) => { state = "missing"; say({ type: "part", part: name, state: "no-model", detail: text(e) }); }); } return it; }; };
const body = later<Finder>("body", "PoseLandmarker", () => start.bodyModelUrl, { numPoses: 1 }), person = later<Segmenter>("person", "ImageSegmenter", () => start.personModelUrl, { outputCategoryMask: false, outputConfidenceMasks: true });

let sheet: OffscreenCanvas | null = null;
const copyOf = (p: ImageBitmap): ImageBitmap => { if (!sheet || sheet.width !== p.width || sheet.height !== p.height) sheet = new OffscreenCanvas(p.width, p.height); sheet.getContext("2d")!.drawImage(p, 0, 0); return sheet.transferToImageBitmap(); };
async function begin(s: VisionStart): Promise<void> {
  start = s; const mod = await import(/* @vite-ignore */ s.moduleUrl) as Record<string, { createFromOptions(f: unknown, o: unknown): Promise<unknown> }>;
  // MediaPipe looks for its loader in a global that it empties after each use; in a module worker the loader is a module and runs only once, so it is put back before every detector
  const wasm = `${s.wasmBase}/vision_wasm_module_internal`, factory = ((await import(/* @vite-ignore */ `${wasm}.js`)) as { default: unknown }).default, files = { wasmLoaderPath: "", wasmBinaryPath: `${wasm}.wasm` };
  let queue: Promise<unknown> = Promise.resolve();
  make = <T,>(kind: string, model: string, more: object, gpu: boolean) => { const one = (delegate: "GPU" | "CPU") => { me.ModuleFactory = factory; return mod[kind].createFromOptions(files, { baseOptions: { modelAssetPath: model, delegate }, runningMode: "VIDEO", ...more }); };
    const r = queue.then(() => (gpu ? one("GPU").catch(() => one("CPU")) : one("CPU"))) as Promise<T>; queue = r.catch(() => {}); return r; };
  hands = await make<Finder>("HandLandmarker", s.modelUrl, { numHands: s.hands }, s.gpu); handsGpu = s.gpu; say({ type: "ready" });
}
function look(q: VisionAsk): void {
  const a = performance.now(); let r: Found = {}, shown: ImageBitmap | null = q.picture;
  try { r = hands!.detectForVideo(q.picture, q.t); wrong = 0; } catch (e) { say({ type: "trouble", detail: text(e) });
    // a graphics driver that fails again and again: go on with the processor
    if (handsGpu && ++wrong >= 3) { handsGpu = false; void make<Finder>("HandLandmarker", start.modelUrl, { numHands: start.hands }, false).then((d) => { hands = d; }, (x) => say({ type: "trouble", detail: text(x) })); } }
  const ms = performance.now() - a, wantBody = q.body && turn++ % 2 === 0, finder = q.body ? body() : null, b = wantBody ? finder : null;
  if (q.backdrop.mode !== "none") { const s = person(); shown = null; // never the bare picture while a backdrop is asked for
    if (s) try { const m = s.segmentForVideo(q.picture, q.t), c = m.confidenceMasks; if (c?.length) { const k = c[c.length - 1]; shown = paint(q.picture, { data: k.getAsFloat32Array(), width: k.width, height: k.height }, q.backdrop); } m.close(); } catch (e) { say({ type: "trouble", detail: text(e) }); } }
  else if (b) shown = copyOf(q.picture);   // the picture is still needed for the body
  // the hands go out first, with the picture they were found in; the body, slower and only every second time, follows
  say({ type: "hands", id: q.id, ms, landmarks: (r.landmarks ?? []) as never, world: (r.worldLandmarks ?? []) as never, sides: (r.handedness ?? []).map((h) => h[0]?.categoryName ?? ""), picture: shown }, shown ? [shown] : []);
  if (b) try { const f = b.detectForVideo(q.picture, q.t); say({ type: "body", id: q.id, landmarks: (f.landmarks?.[0] ?? null) as never, world: (f.worldLandmarks?.[0] ?? null) as never }); } catch (e) { say({ type: "trouble", detail: text(e) }); }
  if (shown !== q.picture) q.picture.close(); say({ type: "done", id: q.id });
}
me.onmessage = (e) => { const m = e.data; if (m.type === "start") begin(m).catch((x) => say({ type: "failed", detail: text(x) })); else look(m); };
