import { describe, it, expect } from "vitest";
import { tubeBend } from "../src/tubebend";
describe("tube bend geometry (B)", () => {
  const base = { lengthMm: 110, wireOffsetMm: 1.5, epsPct: 4 };
  it("no drive: straight", () => { const o = tubeBend({ ...base, drive: [0, 0, 0, 0] }); expect(o.angleDeg).toBe(0); expect(o.tipLatMm).toBe(0); expect(o.tipHeightMm).toBeCloseTo(110, 6); });
  it("E wire only bends toward E; angle = contraction difference / (2 r)", () => {
    const o = tubeBend({ ...base, drive: [1, 0, 0, 0] });
    expect(o.dirDeg).toBeCloseTo(0, 6); expect(o.contractMm[0]).toBeCloseTo(4.4, 6);
    expect(o.angleDeg).toBeCloseTo(((4.4 / (2 * 1.5)) * (1 - 0.01) * 180) / Math.PI, 3); expect(o.tipLatMm).toBeGreaterThan(0);
  });
  it("opposite wires cancel; N gives 90 degrees", () => {
    expect(tubeBend({ ...base, drive: [1, 0, 1, 0] }).angleDeg).toBeCloseTo(0, 9);
    expect(tubeBend({ ...base, drive: [0, 1, 0, 0] }).dirDeg).toBeCloseTo(90, 6);
  });
  it("arc length is preserved", () => { const o = tubeBend({ ...base, drive: [1, 0, 0, 0] }, 200); let s = 0; for (let i = 1; i < o.line.length; i++) s += Math.hypot(o.line[i][0] - o.line[i - 1][0], o.line[i][1] - o.line[i - 1][1]); expect(s).toBeCloseTo(110 * (1 - 0.01), 1); });
  it("all four wires shorten the tube without bending it", () => { const o = tubeBend({ ...base, drive: [1, 1, 1, 1] }); expect(o.angleDeg).toBeCloseTo(0, 9); expect(o.tipHeightMm).toBeCloseTo(110 * 0.96, 6); });
});
