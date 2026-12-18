import { describe, expect, it } from "vitest";
import { orbitBy, panBy, zoomBy, PITCH_LIMIT, DIST_MIN, DIST_MAX, type OrbitState } from "../src/stagePanel";

const o: OrbitState = { yawDeg: 25, pitchDeg: 30, distance: 10, target: [0, 1, 0] };
describe("stage camera control", () => {
  it("orbit turns and may look up from below, clamped at the poles", () => {
    expect(orbitBy(o, 100, 0).yawDeg).toBeCloseTo(25 - 40);
    expect(orbitBy(o, 0, -1000).pitchDeg).toBe(-PITCH_LIMIT);
    expect(orbitBy(o, 0, 1000).pitchDeg).toBe(PITCH_LIMIT);
  });
  it("zoom is multiplicative and clamped", () => {
    expect(zoomBy(o, -400).distance).toBeLessThan(10); expect(zoomBy(o, 400).distance).toBeGreaterThan(10);
    expect(zoomBy(o, -1e6).distance).toBe(DIST_MIN); expect(zoomBy(o, 1e6).distance).toBe(DIST_MAX);
  });
  it("pan moves the target; no movement keeps it", () => {
    expect(panBy(o, 0, 0, 600).target).toEqual(o.target);
    const t = panBy({ ...o, yawDeg: 0, pitchDeg: 0 }, 100, 0, 600).target; expect(t[0]).toBeLessThan(0); expect(t[1]).toBeCloseTo(1);
  });
});
