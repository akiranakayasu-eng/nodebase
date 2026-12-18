import { describe, it, expect } from "vitest";
import { parseBodyFrame, jointOf, bodyCenter, BodyTracker, BODY_JOINTS, JOINT_COUNT, emptyFrame } from "../src";
const joints = (x: number, conf = 1) => Array.from({ length: JOINT_COUNT }, (_, k) => ({ x: x + k * 0.01, y: 1 + k * 0.02, z: 2, conf }));
describe("body frames", () => {
  it("has 32 joints with head and hands", () => { expect(JOINT_COUNT).toBe(32); expect(BODY_JOINTS.indexOf("head")).toBe(26); expect(BODY_JOINTS.indexOf("hand_left")).toBe(8); });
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
