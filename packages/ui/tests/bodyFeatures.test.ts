import { describe, it, expect } from "vitest";
import { bodyFeatureNodeTypes, linkNodeTypes, pushBodyFrame, stopBody } from "../src";
const node = (types: { type: string; evaluate(c: never): void }[], t: string) => types.find((n) => n.type === t)!;
const mk = (type: string, params: Record<string, unknown> = {}, all = bodyFeatureNodeTypes as never[]) => { const n = node(all as never, type); const state: Record<string, unknown> = {}; return { run(dt = 1 / 30, inputs: Record<string, unknown> = {}) { const outputs: Record<string, unknown> = {}; n.evaluate({ inputs, outputs, state, params, time: 0, dt, rng: Math.random } as never); return Object.fromEntries(Object.entries(outputs).map(([k, v]) => [k, (v as Float32Array)[0]])); } }; };
const joints = (x: number, y = 0, z = 2) => Object.fromEntries(["pelvis", "spine_navel", "spine_chest", "neck", "clavicle_l", "shoulder_l", "elbow_l", "wrist_l", "hand_l", "handtip_l", "thumb_l", "clavicle_r", "shoulder_r", "elbow_r", "wrist_r", "hand_r", "handtip_r", "thumb_r", "hip_l", "knee_l", "ankle_l", "foot_l", "hip_r", "knee_r", "ankle_r", "foot_r", "head", "nose", "eye_l", "ear_l", "eye_r", "ear_r"].map((n) => [n, [x, y, z, 3]]));
const frame = (cx: number, over: Record<string, unknown> = {}) => ({ present: true, centroid: [cx, 0, 2], bodies: [{ id: 1, joints: joints(cx) }], ...over });
let clock = 0; const push = (f: unknown) => { clock += 33; pushBodyFrame(f, clock); };

describe("body feature nodes", () => {
  it("speed follows the person, and does not change between ticks without a new frame", () => {
    stopBody(); const n = mk("feature.speed", { joint: -1, max: 2 }); push(frame(0)); n.run(); push(frame(0.1)); const a = n.run(); expect(a.speed).toBeCloseTo(3, 0); expect(a.norm).toBe(1);
    const again = n.run(1 / 60); expect(again.speed).toBe(a.speed); push(frame(0.1)); expect(n.run().speed).toBeCloseTo(0, 5);
  });
  it("height from the y axis (pointing down) and the sensor's floor height", () => {
    stopBody(); push({ present: true, centroid: [0, 0, 2], bodies: [{ id: 1, joints: joints(0, -0.2) }] }); const r = mk("feature.height", { joint: 26, floor: 1.5, max: 2 }).run(); expect(r.height).toBeCloseTo(1.7, 5); expect(r.norm).toBeCloseTo(0.85, 5);
  });
  it("spread is the distance between the hands", () => {
    stopBody(); const j = joints(0) as Record<string, number[]>; j.hand_l = [-0.8, 0, 2, 3]; j.hand_r = [0.8, 0, 2, 3]; push({ present: true, width: 1.2, bodies: [{ id: 1, joints: j }] }); const r = mk("feature.spread", { max: 1.6 }).run(); expect(r.hands).toBeCloseTo(1.6, 5); expect(r.norm).toBeCloseTo(1, 5); expect(r.width).toBeCloseTo(1.2, 5);
  });
  it("zone: enter, inside, dwell, exit", () => {
    stopBody(); const z = mk("feature.zone", { x0: -1, z0: 1, x1: 1, z1: 3, joint: -1 }); push(frame(3)); expect(z.run().inside).toBe(0); push(frame(0)); const e = z.run(); expect(e.inside).toBe(1); expect(e.enter).toBe(1); expect(z.run().enter).toBe(0);
    push(frame(0)); expect(z.run(0.5).dwell).toBeGreaterThan(0.4); push(frame(3)); const x = z.run(); expect(x.exit).toBe(1); expect(x.inside).toBe(0); push({ present: false }); expect(z.run().inside).toBe(0);
  });
  it("energy: moving gives energy, holding still for long enough gives still", () => {
    stopBody(); const n = mk("feature.energy", { window: 1, max: 1, stillBelow: 0.05, stillFor: 1 }); let last = { energy: 0, norm: 0, still: 0 };
    for (let i = 0; i < 30; i++) { push(frame(i * 0.03)); last = n.run() as never; } expect(last.energy).toBeGreaterThan(0.5); expect(last.still).toBe(0);
    for (let i = 0; i < 90; i++) { push(frame(1)); last = n.run() as never; } expect(last.energy).toBeLessThan(0.05); expect(last.still).toBe(1);
  });
  it("distance between two people", () => {
    stopBody(); push({ present: true, bodies: [{ id: 1, joints: joints(0) }, { id: 2, joints: joints(1.5) }] }); const r = mk("feature.distance", { a: 0, b: 1, max: 3 }).run(); expect(r.distance).toBeCloseTo(1.5, 5); expect(r.norm).toBeCloseTo(0.5, 5); expect(r.both).toBe(1); expect(mk("feature.distance", { a: 0, b: 5 }).run().both).toBe(0);
  });
});
describe("link nodes", () => {
  const L = linkNodeTypes as never[];
  it("map, smooth, trigger, hold, quantize on a value", () => {
    expect(mk("link.map", { inLo: 0, inHi: 2, outLo: 0, outHi: 100 }, L).run(1 / 30, { in: Float32Array.of(1) }).out).toBe(50);
    const s = mk("link.smooth", { attack: 0, release: 1 }, L); s.run(0.1, { in: Float32Array.of(1) }); expect(s.run(0.1, { in: Float32Array.of(0) }).out).toBeGreaterThan(0.8);
    const t = mk("link.trigger", { on: 0.6, off: 0.4 }, L); expect(t.run(0.1, { in: Float32Array.of(0.7) })).toMatchObject({ state: 1, rise: 1, fall: 0 }); expect(t.run(0.1, { in: Float32Array.of(0.5) })).toMatchObject({ state: 1, rise: 0 }); expect(t.run(0.1, { in: Float32Array.of(0.1) })).toMatchObject({ state: 0, fall: 1 });
    const h = mk("link.hold", { hold: 1, fall: 1 }, L); h.run(0.1, { in: Float32Array.of(1) }); expect(h.run(0.5, { in: Float32Array.of(0) }).out).toBe(1);
    expect(mk("link.quantize", { steps: 5 }, L).run(1, { in: Float32Array.of(0.4) }).out).toBe(0.5);
  });
  it("works on a bundle of values, one tracker per value", () => {
    const t = mk("link.trigger", { on: 0.5, off: 0.5 }, L); const o: Record<string, unknown> = {}; node(L as never, "link.trigger").evaluate({ inputs: { in: Float32Array.of(0.9, 0.1) }, outputs: o, state: {}, params: { on: 0.5, off: 0.5 }, time: 0, dt: 0.1, rng: Math.random } as never); expect(Array.from(o.state as Float32Array)).toEqual([1, 0]); void t;
  });
});
