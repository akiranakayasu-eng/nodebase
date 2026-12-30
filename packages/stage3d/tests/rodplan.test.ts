import { describe, expect, it } from "vitest";
import { rodBounds, rodInstanceCount, rodMatrices, rodPoints, type RodItem } from "../src/rodplan";
const size = { length: 100, diameter: 5 };
describe("rod plan", () => {
  it("counts one instance per segment", () => { expect(rodInstanceCount([{ base: [0, 0, 0], bendDeg: 0, segments: 3 }, { base: [1, 0, 0], bendDeg: 10 }, { base: [2, 0, 0], bendDeg: 0, segments: 0 }])).toBe(3 + 8 + 1); });
  it("a straight rod is a straight line of the full length along its direction", () => {
    const p = rodPoints({ base: [10, 0, 0], dir: [0, 2, 0], bendDeg: 0, segments: 4 }, size); expect(p).toHaveLength(5);
    expect(p[4][0]).toBeCloseTo(10, 6); expect(p[4][1]).toBeCloseTo(100, 6); expect(p[4][2]).toBeCloseTo(0, 6);
  });
  it("a bent rod turns its tip by the bend, towards the chosen side, and stays shorter than it is long", () => {
    const r: RodItem = { base: [0, 0, 0], dir: [0, 1, 0], bendDeg: 60, bendAzDeg: 0, segments: 12 }, p = rodPoints(r, size), tip = p[12];
    const chord = Math.hypot(...tip); expect(chord).toBeLessThan(100); expect(chord).toBeGreaterThan(80);
    const a = rodPoints({ ...r, bendAzDeg: 90 }, size)[12]; expect(Math.hypot(a[0] - tip[0], a[1] - tip[1], a[2] - tip[2])).toBeGreaterThan(10); // the other azimuth bends elsewhere
    expect(Math.abs(a[1] - tip[1])).toBeLessThan(1e-6); // same height: a turn around the direction
  });
  it("matrices: one per segment, scale = diameter x slightly longer segment, centred between its two ends", () => {
    const m = rodMatrices([{ base: [0, 0, 0], dir: [0, 1, 0], bendDeg: 0, segments: 2 }], size);
    expect(m.length).toBe(32); const len = Math.hypot(m[4], m[5], m[6]); expect(len).toBeCloseTo(50 * 1.04, 5); expect(Math.hypot(m[0], m[1], m[2])).toBeCloseTo(5, 6);
    expect(m[13]).toBeCloseTo(25, 6); expect(m[16 + 13]).toBeCloseTo(75, 6); expect(m[15]).toBe(1);
  });
  it("bounds carry the points for a tight Fit", () => {
    expect(rodBounds([], size)).toBeNull();
    const b = rodBounds([{ base: [0, 0, 0], bendDeg: 0 }, { base: [500, 0, 0], bendDeg: 0 }], size)!; expect(b.points!.length).toBe(6); expect(b.center[0]).toBeCloseTo(250, 0); expect(b.radius).toBeGreaterThan(250);
  });
});
