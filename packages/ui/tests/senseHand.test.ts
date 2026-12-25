import { describe, it, expect } from "vitest";
import { startHandTracker, createHandSource, createHandNode, type VisionModule, type HandStatus } from "../src/senseHand";
const video = () => ({ srcObject: null as unknown, readyState: 4, play: async () => {} });
const handLm = () => { const lm = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.6 })); lm[0] = { x: 0.5, y: 0.8 }; lm[9] = { x: 0.5, y: 0.6 }; [4, 8, 12, 16, 20].forEach((i, k) => { lm[i] = { x: 0.3 + k * 0.1, y: 0.2 }; }); return lm; };
const runner = () => { const q: (() => void)[] = []; return { schedule: (cb: () => void) => { q.push(cb); return () => { q.length = 0; }; }, step: () => q.shift()?.() }; };
const stream = () => { const s = { stopped: 0, getTracks: () => [{ stop: () => { s.stopped++; } }] }; return s; };
const base = (over: object) => { const seen: HandStatus[] = [], src = createHandSource(() => 0); return { seen, src, opts: { video: video(), source: src, moduleUrl: "m", wasmBase: "w", modelUrl: "x", onStatus: (s: HandStatus) => seen.push(s), ...over } }; };
describe("sense.hand tracker never throws", () => {
  it("camera refused -> no-camera", async () => { const b = base({ deps: { getStream: async () => { throw new Error("NotAllowedError"); } } }); const t = await startHandTracker(b.opts); expect(t.status()).toBe("no-camera"); expect(b.src.get().present).toBe(0); });
  it("module missing -> unavailable, camera released", async () => { const s = stream(), b = base({ deps: { getStream: async () => s, loadModule: async () => { throw new Error("404"); } } }); const t = await startHandTracker(b.opts); expect(t.status()).toBe("unavailable"); expect(s.stopped).toBe(1); });
  it("model missing -> no-model, camera released", async () => {
    const s = stream(), mod: VisionModule = { FilesetResolver: { forVisionTasks: async () => ({}) }, HandLandmarker: { createFromOptions: async () => { throw new Error("404"); } } };
    const b = base({ deps: { getStream: async () => s, loadModule: async () => mod } }); const t = await startHandTracker(b.opts); expect(t.status()).toBe("no-model"); expect(s.stopped).toBe(1);
  });
  it("runs: landmarks -> node outputs; no hand -> present 0 and values held; stop releases the camera", async () => {
    const s = stream(), r = runner(); let hand = true;
    const mod: VisionModule = { FilesetResolver: { forVisionTasks: async () => ({}) }, HandLandmarker: { createFromOptions: async () => ({ detectForVideo: () => ({ landmarks: hand ? [handLm()] : [], worldLandmarks: hand ? [handLm()] : [] }) }) } };
    const b = base({ deps: { getStream: async () => s, loadModule: async () => mod, schedule: r.schedule, now: () => 0 } }); const t = await startHandTracker(b.opts);
    const node = createHandNode(b.src), st = {}, run = () => { const outputs: Record<string, Float32Array> = {}; node.evaluate({ params: { smooth: 0 }, state: st, outputs } as never); return outputs; };
    expect(t.status()).toBe("running"); r.step(); const a = run(); expect(a.present[0]).toBe(1); expect(a.x[0]).toBeCloseTo(0.5, 5); expect(a.openness[0]).toBeGreaterThan(0.3); expect(a.joints.length).toBe(63); expect(a.joints[1]).toBeCloseTo(0.8, 5);
    hand = false; r.step(); const z = run(); expect(z.present[0]).toBe(0); expect(z.x[0]).toBeCloseTo(0.5, 5); expect(z.joints.length).toBe(0);
    t.stop(); expect(s.stopped).toBe(1); expect(b.seen).toEqual(["starting", "running", "stopped"]);
  });
});

import { handStatus, handCameraState, setHandDevice, startHandCamera, stopHandCamera, subscribeHandCamera } from "../src/senseHand";
describe("shared hand camera: status and device choice", () => {
  it("publishes the status, keeps the chosen device, restarts on the new camera without reloading", async () => {
    const asked: (string | undefined)[] = [], mod: VisionModule = { FilesetResolver: { forVisionTasks: async () => ({}) }, HandLandmarker: { createFromOptions: async () => ({ detectForVideo: () => ({ landmarks: [] }) }) } };
    const deps = { getStream: async () => { asked.push(handCameraState().deviceId); return stream(); }, loadModule: async () => mod, schedule: () => () => {}, now: () => 0 };
    let n = 0; const off = subscribeHandCamera(() => { n++; });
    expect(handStatus()).toBe("idle");
    await startHandCamera(video(), { moduleUrl: "m", wasmBase: "w", modelUrl: "x" }, deps);
    expect(handStatus()).toBe("running"); setHandDevice("cam-2");
    await new Promise((r) => setTimeout(r, 0)); await new Promise((r) => setTimeout(r, 0));
    expect(handCameraState().deviceId).toBe("cam-2"); expect(asked).toEqual(["", "cam-2"]); expect(handStatus()).toBe("running"); expect(n).toBeGreaterThan(2);
    stopHandCamera(); expect(handStatus()).toBe("stopped"); setHandDevice(""); off();
  });
});

describe("shared hand camera: detector read-out keeps coming after start", () => {
  it("stats reach the shared state while running, and stop after Stop", async () => {
    let tick = 0, q: (() => void) | null = null; const mod: VisionModule = { FilesetResolver: { forVisionTasks: async () => ({}) }, HandLandmarker: { createFromOptions: async () => ({ detectForVideo: () => ({ landmarks: [handLm()] }) }) } };
    const deps = { getStream: async () => stream(), loadModule: async () => mod, schedule: (cb: () => void) => { q = cb; return () => { q = null; }; }, now: () => (tick += 400) };
    await startHandCamera(video(), { moduleUrl: "m", wasmBase: "w", modelUrl: "x" }, deps);
    for (let i = 0; i < 8; i++) q?.();
    expect(handCameraState().stats.fps).toBeGreaterThan(0); expect(handCameraState().stats.seen).toBe(1);
    stopHandCamera(); expect(handCameraState().stats.fps).toBe(0);
  });
});

describe("many hands", () => {
  const hand = (x: number, y: number) => ({ x, y, openness: 0.5, pinch: 0.2, present: 1 as const });
  const lm = Array.from({ length: 21 }, (_, i) => ({ x: i / 40, y: i / 40, z: 0 }));
  it("keeps each hand in its slot while both stay in view, and frees the slot when one leaves", () => {
    let t = 0; const src = createHandSource(() => t, 0.5);
    src.setAll([{ f: hand(0.2, 0.5), image: lm, side: "left" }, { f: hand(0.8, 0.5), image: lm, side: "right" }]);
    expect(src.count()).toBe(2); expect(src.get({ index: 1 }).x).toBe(0.2); expect(src.get({ index: 2 }).x).toBe(0.8);
    t = 0.1; src.setAll([{ f: hand(0.82, 0.5), image: lm, side: "right" }, { f: hand(0.21, 0.5), image: lm, side: "left" }]); // order swapped by the detector
    expect(src.get({ index: 1 }).x).toBe(0.21); expect(src.get({ index: 2 }).x).toBe(0.82);
    expect(src.get({ side: "right" }).x).toBe(0.82); expect(src.get({ side: "left" }).x).toBe(0.21);
    t = 0.2; src.setAll([{ f: hand(0.83, 0.5), image: lm, side: "right" }]);
    expect(src.count()).toBe(1); expect(src.get({ index: 1 }).present).toBe(0); expect(src.get({ index: 2 }).x).toBe(0.83); expect(src.points({ index: 2 }).length).toBe(42);
    t = 0.9; expect(src.count()).toBe(0);
  });
  it("sense.hand picks a hand by side or index and reports the count", () => {
    const src = createHandSource(() => 0, 0.5); src.setAll([{ f: hand(0.2, 0.5), side: "left" }, { f: hand(0.8, 0.5), side: "right" }]);
    const node = createHandNode(src), run = (params: object) => { const c: any = { params: { smooth: 0, ...params }, state: {}, outputs: {}, inputs: {} }; node.evaluate(c); return c.outputs; };
    expect(run({}).x[0]).toBeCloseTo(0.2); expect(run({ index: 2 }).x[0]).toBeCloseTo(0.8); expect(run({ side: 2 }).x[0]).toBeCloseTo(0.8); expect(run({ side: 1 }).count[0]).toBe(2);
  });
});
describe("sense.hand handedness side", () => {
  const run = async (name: string, swapSides?: boolean) => {
    const src = createHandSource(() => 0), r = runner(), lm = handLm();
    const t = await startHandTracker({ video: video(), source: src, moduleUrl: "m", wasmBase: "w", modelUrl: "x", ...(swapSides === undefined ? {} : { swapSides }), deps: {
      getStream: async () => stream(), loadModule: async () => ({ FilesetResolver: { forVisionTasks: async () => ({}) }, HandLandmarker: { createFromOptions: async () => ({ detectForVideo: () => ({ landmarks: [lm], handedness: [[{ categoryName: name }]] }) }) } }) as unknown as VisionModule, schedule: r.schedule, now: () => 0 } } as never);
    r.step(); const side = src.hands()[0]?.side; t.stop(); return side;
  };
  it("default: the model's names are used as they are (Left -> left)", async () => { expect(await run("Left")).toBe("left"); expect(await run("Right")).toBe("right"); });
  it("swapSides:true: the names are swapped", async () => { expect(await run("Left", true)).toBe("right"); expect(await run("Right", true)).toBe("left"); });
});
