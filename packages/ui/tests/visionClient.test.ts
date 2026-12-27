import { afterEach, describe, expect, it, vi } from "vitest";
import { cameraBackdrop, cleanBackdrop, personAlpha, setCameraBackdrop, BACKDROP_DEFAULT, BLUR_MAX } from "../src/cameraBackdrop";
import { createCameraBodySource } from "../src/cameraBody";
import { createHandSource, handCameraPicture, handCameraState, setHandBody, startHandCamera, startHandTracker, stopHandCamera, type VideoLike } from "../src/senseHand";
import { onNewPicture, startVision, type VisionAnswer, type VisionAsk, type VisionStart, type VisionWorkerLike } from "../src/visionClient";

const lm = (dx = 0) => Array.from({ length: 21 }, (_, i) => ({ x: 0.3 + dx + i / 100, y: 0.8 - i / 60, z: 0 }));
type Bitmap = ImageBitmap & { closed: boolean }; const bitmap = (): Bitmap => { const b = { width: 640, height: 480, closed: false, close() { b.closed = true; } }; return b as unknown as Bitmap; };
/** A worker that answers when told to. */
const fakeWorker = (start: "ready" | "failed" = "ready") => { const sent: VisionAsk[] = [], w: VisionWorkerLike & { ended: boolean; started: VisionStart | null; say(m: VisionAnswer): void } = { ended: false, started: null, onmessage: null, onerror: null, terminate() { w.ended = true; }, say: (m) => w.onmessage?.({ data: m }),
  postMessage(m) { if (m.type === "start") { w.started = m; queueMicrotask(() => w.say(start === "ready" ? { type: "ready" } : { type: "failed", detail: "no wasm" })); } else sent.push(m); } }; return { w, sent }; };
/** A video whose pictures come when told to (the browser's own notice). */
const fakeVideo = () => { let cb: ((n: number, m: { captureTime?: number }) => void) | null = null; const v = { srcObject: null, readyState: 4, currentTime: 0, videoWidth: 640, videoHeight: 480, play() {}, requestVideoFrameCallback(f: typeof cb) { cb = f; return 1; }, cancelVideoFrameCallback() { cb = null; } }; return { v: v as unknown as VideoLike, next: (captureTime?: number) => { v.currentTime += 1 / 30; const f = cb; cb = null; f?.(0, { captureTime }); } }; };
const settle = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
const files = { moduleUrl: "m", wasmBase: "w", modelUrl: "x", bodyModelUrl: "b", personModelUrl: "p" };
const setup = async (o: { start?: "ready" | "failed" } = {}) => { const f = fakeWorker(o.start), video = fakeVideo(), src = createHandSource(() => 1), body = createCameraBodySource(() => 1), pics: (ImageBitmap | null)[] = [], given: Bitmap[] = []; let want = false, stopped = 0, now = 1000, inPage = 0;
  const t = await startHandTracker({ video: video.v, source: src, body: () => want, bodyOut: body, onPicture: (p) => pics.push(p), ...files, deps: { getStream: async () => ({ getTracks: () => [{ stop() { stopped++; } }] }), now: () => now, schedule: () => () => {}, worker: () => f.w, grab: async () => { const b = bitmap(); given.push(b); return b; },
    loadModule: async () => { inPage++; return { FilesetResolver: { forVisionTasks: async () => ({}) }, HandLandmarker: { createFromOptions: async () => ({ detectForVideo: () => ({}) }) } }; } } });
  return { ...f, t, video, src, body, pics, given, want: (v: boolean) => { want = v; }, at: (v: number) => { now = v; }, stopped: () => stopped, inPage: () => inPage }; };
const hands = (id: number, picture: ImageBitmap | null = null, x = 0): VisionAnswer => ({ type: "hands", id, ms: 12, landmarks: [lm(x)], world: [lm(x)], sides: ["Right"], picture });
afterEach(() => { stopHandCamera(); setCameraBackdrop(BACKDROP_DEFAULT); setHandBody(false); vi.useRealTimers(); });

describe("the detectors in their own worker", () => {
  it("one picture is on its way at a time; the newest one is next; the hand carries the moment its picture was taken", async () => {
    const x = await setup(); expect(x.t.status()).toBe("running"); expect(x.inPage()).toBe(0); expect(x.w.started).toMatchObject({ modelUrl: "x", personModelUrl: "p", hands: 1 });
    x.video.next(960); await settle(); expect(x.sent).toHaveLength(1); x.video.next(980); x.video.next(995); await settle(); expect(x.sent).toHaveLength(1);
    x.w.say(hands(1)); expect(x.src.hands()[0].time).toBeCloseTo(0.96); x.w.say({ type: "done", id: 1 }); await settle(); expect(x.sent).toHaveLength(2); x.w.say(hands(2)); expect(x.src.hands()[0].time).toBeCloseTo(0.995);
    x.w.say({ type: "done", id: 2 }); await settle(); expect(x.sent).toHaveLength(2);   // no new picture: not the same one again
    x.t.stop(); expect(x.w.ended).toBe(true); expect(x.stopped()).toBe(1); expect(x.src.count()).toBe(0); });
  it("the body only while asked for", async () => { const x = await setup(); x.video.next(); await settle(); expect(x.sent[0].body).toBe(false); x.w.say({ type: "done", id: 1 }); x.want(true); x.video.next(); await settle(); expect(x.sent[1].body).toBe(true);
    x.w.say({ type: "body", id: 2, landmarks: Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0 })), world: Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0 })) }); expect(x.body.get()?.time).toBeCloseTo(1); x.w.say({ type: "done", id: 2 }); x.want(false); x.video.next(); await settle(); expect(x.body.get()).toBeNull(); x.t.stop(); });
  it("a worker that does not start: the detectors run in the page", async () => { const x = await setup({ start: "failed" }); expect(x.w.ended).toBe(true); expect(x.inPage()).toBe(1); expect(x.t.status()).toBe("running"); x.t.stop(); });
  it("an error in the worker does not stop the pictures", async () => { const x = await setup(); x.video.next(); await settle(); x.w.onerror?.(new Error("boom")); x.video.next(); await settle(); expect(x.sent).toHaveLength(2); x.t.stop(); });
  it("no worker at all rejects", async () => { await expect(startVision(() => { throw new Error("no Worker"); }, { ...files, hands: 1, gpu: false })).rejects.toThrow("no Worker"); });
});
describe("the shown picture and its backdrop", () => {
  it("is the one the hands were found in, closed when the next one comes; with a backdrop never the bare one", async () => {
    const f = fakeWorker(), video = fakeVideo(), deps = { getStream: async () => ({ getTracks: () => [{ stop() {} }] }), now: () => 1000, worker: () => f.w, grab: async () => bitmap() };
    await startHandCamera(video.v, files, deps); expect(handCameraPicture()).toBe(video.v); video.next(); await settle(); const a = bitmap(), b = bitmap(); f.w.say(hands(1, a)); expect(handCameraPicture()).toBe(a); f.w.say({ type: "done", id: 1 });
    setCameraBackdrop({ mode: "blur" }); video.next(); await settle(); expect(f.sent[1].backdrop.mode).toBe("blur"); expect(handCameraState().person).toBe("starting"); f.w.say(hands(2, null)); expect(handCameraPicture()).toBeNull(); expect(a.closed).toBe(true); f.w.say({ type: "part", part: "person", state: "running" }); expect(handCameraState().person).toBe("running"); f.w.say({ type: "done", id: 2 });
    video.next(); await settle(); f.w.say(hands(3, b)); expect(handCameraPicture()).toBe(b); stopHandCamera(); expect(b.closed).toBe(true); expect(handCameraPicture()).toBeNull(); expect(handCameraState().person).toBe("off"); });
  it("detectors in the page: the video itself, but nothing while a backdrop is asked for", async () => { const f = fakeWorker("failed"), video = fakeVideo();
    await startHandCamera(video.v, files, { getStream: async () => ({ getTracks: () => [{ stop() {} }] }), now: () => 1000, schedule: () => () => {}, worker: () => f.w, grab: async () => bitmap(), loadModule: async () => ({ FilesetResolver: { forVisionTasks: async () => ({}) }, HandLandmarker: { createFromOptions: async () => ({ detectForVideo: () => ({}) }) } }) });
    expect(handCameraPicture()).toBe(video.v); setCameraBackdrop({ mode: "colour" }); expect(handCameraPicture()).toBeNull(); });
  it("settings: unknown values fall back, the strength is held in its range", () => { expect(cleanBackdrop({ mode: "x", colour: "red", blur: 999 })).toEqual({ ...BACKDROP_DEFAULT, blur: BLUR_MAX }); setCameraBackdrop({ mode: "colour", colour: "#ABCDEF" }); expect(cameraBackdrop()).toMatchObject({ mode: "colour", colour: "#abcdef" }); });
  it("the person's edge: sure places whole, unsure ones soft, and calmer with the picture before", () => { expect([...personAlpha([0, 0.2, 0.5, 0.8, 1], null)]).toEqual([0, 0, 128, 255, 255]); const was = personAlpha([1], null); expect(personAlpha([0], was)[0]).toBeGreaterThan(50); });
});
describe("a new picture is told once", () => {
  it("by the browser's notice, with the time it was taken; by the timer while that is silent", () => { vi.useFakeTimers(); let now = 1000; const f = fakeVideo(), got: number[] = [], off = onNewPicture(f.v as never, (t) => got.push(t), () => now); f.next(980); f.next(); f.next(-5000); expect(got).toEqual([980, 1000, 1000]);
    now = 1500; vi.advanceTimersByTime(60); expect(got).toHaveLength(3); (f.v as unknown as { currentTime: number }).currentTime = 9; vi.advanceTimersByTime(60); expect(got).toEqual([980, 1000, 1000, 1500]); off(); (f.v as unknown as { currentTime: number }).currentTime = 10; vi.advanceTimersByTime(60); expect(got).toHaveLength(4); });
});
describe("a hand keeps its side", () => {
  it("one picture that names the other side changes nothing; eight do; a hand somewhere else is another hand at once", () => { const s = createHandSource(() => 0), f = (x: number) => ({ x, y: 0.5, openness: 1, pinch: 0, present: 1 as const }), put = (side: "left" | "right", x = 0.3) => { s.setAll([{ f: f(x), side }]); return s.hands()[0].side; };
    put("right"); expect(put("left")).toBe("right"); expect(put("right")).toBe("right"); for (let i = 0; i < 7; i++) expect(put("left")).toBe("right"); expect(put("left")).toBe("left"); expect(put("right", 0.8)).toBe("right"); });
});
