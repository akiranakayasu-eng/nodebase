import { describe, it, expect } from "vitest";
import { parseBodyFrame, jointOf, bodyCenter, BodyTracker, BODY_JOINTS, JOINT_COUNT, emptyFrame } from "../src";
const joints = (x: number, conf = 1) => Array.from({ length: JOINT_COUNT }, (_, k) => ({ x: x + k * 0.01, y: 1 + k * 0.02, z: 2, conf }));
describe("body frames", () => {
  it("has 32 joints with head and hands", () => { expect(JOINT_COUNT).toBe(32); expect(BODY_JOINTS.indexOf("head")).toBe(26); expect(BODY_JOINTS.indexOf("hand_l")).toBe(8); });
  it("reads objects, arrays and a JSON line", () => {
    const f = parseBodyFrame(JSON.stringify({ t: 1.5, bodies: [{ id: 7, joints: joints(0.5) }] })); expect(f.present).toBe(true); expect(f.count).toBe(1); expect(f.bodies[0].id).toBe(7);
    expect(jointOf(f, 0, "head")[0]).toBeCloseTo(0.5 + 26 * 0.01, 5); expect(jointOf(f, 0, 0)[3]).toBe(1);
    const a = parseBodyFrame({ bodies: [Array.from({ length: 32 }, (_, k) => [k, 0, 1, 0.9])] }); expect(jointOf(a, 0, 5)).toEqual([5, 0, 1, expect.closeTo(0.9, 5)]);
  });
  it("uses the sent centroid, velocity and foreground, or derives them", () => {
    const f = parseBodyFrame({ present: true, centroid: [1, 2, 3], velocity: { x: 3, y: 4, z: 0 }, foreground: 0.25 }); expect(f.center).toEqual([1, 2, 3]); expect(f.speed).toBe(5); expect(f.foreground).toBe(0.25);
    const g = parseBodyFrame({ bodies: [{ joints: joints(0) }] }); expect(g.center[2]).toBeCloseTo(2, 5); expect(bodyCenter(g.bodies[0])[0]).toBeCloseTo(0.155, 3);
  });
  it("never throws on bad input", () => { for (const x of ["{", null, 5, [], { bodies: "x" }, { bodies: [null, 3] }]) expect(() => parseBodyFrame(x)).not.toThrow(); expect(parseBodyFrame("{").present).toBe(false); expect(emptyFrame().count).toBe(0); });
  it("derives speed from the centre when none is sent", () => {
    const t = new BodyTracker(); t.update(parseBodyFrame({ present: true, centroid: [0, 0, 2] }), 1 / 30); const f = t.update(parseBodyFrame({ present: true, centroid: [0.1, 0, 2] }), 1 / 30); expect(f.speed).toBeCloseTo(3, 3);
  });
  it("ignores unconfident joints in the centre", () => { const g = parseBodyFrame({ bodies: [{ joints: joints(0, 0.1) }] }); expect(bodyCenter(g.bodies[0])[0]).toBeCloseTo(0, 5); });
});

import { readFileSync, existsSync } from "node:fs";
describe("bridge sample frame", () => {
  const path = new URL("./fixtures/bridge-frame-skeleton.json", import.meta.url);
  const inline = { present: true, n_fg: 10, grid: [8, 2], mask: "/wA=", centroid: [0.125, -0.001, 1.122], velocity: [0, 3, 4], width: 2.7, height: 2.5, depth: 2.9, nearest_z: 0.425, t: 1, bodies: [{ id: 1, joints: { pelvis: [0.1, 0.15, 1.0, 2], head: [0.2, -0.5, 1.1, 3], hand_l: [0.5, -0.1, 0.9, 1] } }] };
  it("reads the bridge's named joints, conf 0..3 and the mask share", () => {
    const f = parseBodyFrame(inline); expect(f.present).toBe(true); expect(f.count).toBe(1); expect(f.center).toEqual([0.125, -0.001, 1.122]); expect(f.speed).toBe(5); expect(f.nearest).toBe(0.425); expect(f.size).toEqual([2.7, 2.5, 2.9]);
    expect(jointOf(f, 0, "head")).toEqual([expect.closeTo(0.2, 5), expect.closeTo(-0.5, 5), expect.closeTo(1.1, 5), 1]); expect(jointOf(f, 0, "pelvis")[3]).toBeCloseTo(2 / 3, 5); expect(jointOf(f, 0, "hand_l")[3]).toBeCloseTo(1 / 3, 5); expect(jointOf(f, 0, "foot_r")).toEqual([0, 0, 0, 0]);
    expect(f.foreground).toBeCloseTo(8 / 16, 5);
  });
  it.skipIf(!existsSync(path))("reads a real frame from the bridge (fixture)", () => {
    const f = parseBodyFrame(readFileSync(path, "utf8")); expect(f.present).toBe(true); expect(f.bodies.length).toBe(1); const h = jointOf(f, 0, "head"); expect(h[2]).toBeGreaterThan(0.3); expect(h[3]).toBeGreaterThan(0.3); expect(f.foreground).toBeGreaterThan(0); expect(f.foreground).toBeLessThan(1);
    for (let k = 0; k < 32; k++) expect(jointOf(f, 0, k)[3], BODY_JOINTS[k]).toBeGreaterThan(0);
  });
  it("a frame with no person has no centre", () => { const f = parseBodyFrame({ present: false, n_fg: 0, grid: [80, 72], mask: "AAAA", t: 2 }); expect(f.present).toBe(false); expect(f.center).toEqual([0, 0, 0]); expect(f.count).toBe(0); });
});
