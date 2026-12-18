import { describe, it, expect } from "vitest";
import { sampleTrack, parseKeys, motionDrive, type MotionParams } from "../src/motion";
const P: MotionParams = { kind: "bend", periodS: 4, angleDeg: 0, amount: 1, segments: 1, lagS: 0.5 };
describe("tracks", () => {
  it("parses, sorts and skips bad keys; interpolates linearly; holds outside; loops; caps", () => {
    expect(parseKeys("2:1, 0:0, x, 1:0.5")).toEqual([[0, 0], [1, 0.5], [2, 1]]);
    const t = { keys: parseKeys("0:0, 1:1") };
    expect(sampleTrack(t, -1)).toBe(0); expect(Math.abs(sampleTrack(t, 0.5) - 0.5)).toBeLessThan(1e-9); expect(sampleTrack(t, 9)).toBe(1);
    expect(Math.abs(sampleTrack({ ...t, loopS: 2 }, 2.5) - 0.5)).toBeLessThan(1e-9);
    expect(sampleTrack({ ...t, maxValue: 0.6 }, 1)).toBe(0.6);
  });
});
describe("motion designs", () => {
  it("bend: only the east wire (angle 0) is on, for about half the period, then released", () => {
    const on = motionDrive(1, P), off = motionDrive(3, P);
    expect(on[0]).toBeGreaterThan(0.95); expect(on[1] + on[2] + on[3]).toBe(0); expect(off.every((v) => v === 0)).toBe(true);
  });
  it("no wire is on for more than 3 s in a row at period 4 (PIC limit), for every kind and segment", () => {
    for (const kind of ["bend", "circle", "travel", "whip"] as const) {
      const run = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]; let worst = 0;
      for (let i = 0; i < 4 * 44 * 3; i++) { const d = motionDrive(i / 44, { ...P, kind, segments: 3 }); for (let j = 0; j < 12; j++) { run[j] = d[j] > 0.08 ? run[j] + 1 / 44 : 0; worst = Math.max(worst, run[j]); } }
      expect(worst, kind).toBeLessThan(3);
    }
  });
  it("circle goes round the four wires; travel delays each segment; 1/2/3 segments give 4/8/12 values", () => {
    const a = motionDrive(0, { ...P, kind: "circle" }), b = motionDrive(1, { ...P, kind: "circle" });
    expect(a[0]).toBeGreaterThan(0.9); expect(b[1]).toBeGreaterThan(0.9); // a quarter period later the north wire leads
    const t = motionDrive(0, { ...P, kind: "travel", segments: 3, lagS: 1 }); expect(t.length).toBe(12); expect(t[4 + 3]).toBeGreaterThan(0.9); // segment 2 is one quarter turn behind
    expect(motionDrive(0, { ...P, segments: 2 }).length).toBe(8);
  });
});
import { createEngine, Registry, type Graph } from "../../core/src";
import { actuatorPlugin } from "../src";
describe("actuator.motion -> actuator.swarm", () => {
  it("one unit's drive is repeated for every tentacle; a 3-segment tentacle bends further than a 1-segment one", () => {
    const run = (segments: number) => {
      const g: Graph = { schemaVersion: 1, plugins: [], groups: [], assets: [], nodes: [{ id: "m", type: "actuator.motion", pos: [0, 0], params: { kind: 0, segments, periodS: 4, angleDeg: 0, amount: 1, lagS: 0 } }, { id: "s", type: "actuator.swarm", pos: [1, 0], params: { count: 50, cols: 10, segments, maxMm: 13 } }, { id: "t", type: "actuator.track", pos: [2, 0], params: {} }], edges: [{ from: ["m", "drive"], to: ["s", "drive"] }] };
      const reg = new Registry(); reg.use(actuatorPlugin);
      const e = createEngine(g, reg, { dt: 1 / 44, seed: 1 }); for (let i = 0; i < 44 * 1.8; i++) e.tick();
      return { tx: e.output("s", "tipX") as Float32Array, tr: e.output("t", "value") as Float32Array };
    };
    const a = run(1), b = run(3);
    expect(a.tx.length).toBe(50); expect(a.tx[0]).toBeGreaterThan(3); expect(Math.abs(a.tx[0] - a.tx[49])).toBeLessThan(1e-4);
    expect(b.tx[0]).toBeGreaterThan(a.tx[0] * 2.5); expect(a.tr.length).toBe(1);
  });
});
