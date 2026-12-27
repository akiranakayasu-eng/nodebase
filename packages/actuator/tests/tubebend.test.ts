import { describe, it, expect } from "vitest";
import { tubeBend, tubePoints3D, approxBendMm, epsForBend, chainBend } from "../src/tubebend";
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
  it("3D points: wires stay at the wire offset from the centre line, and the tip matches the 2D result", () => {
    const p = { ...base, diaMm: 5, drive: [1, 1, 0, 0] as [number, number, number, number] }, g = tubePoints3D(p, 8, 12, 40), o = tubeBend(p, 40);
    const tip = g.centre[40]; expect(Math.hypot(tip[0], tip[2])).toBeCloseTo(o.tipLatMm, 4); expect(tip[1]).toBeCloseTo(o.tipHeightMm, 4);
    for (let i = 0; i <= 40; i += 8) for (const w of g.wires) expect(Math.hypot(w[i][0] - g.centre[i][0], w[i][1] - g.centre[i][1], w[i][2] - g.centre[i][2])).toBeCloseTo(1.5, 6);
    expect(g.rings.length).toBe(9);
    // each ring lies in the plane perpendicular to the centre line (its points are equidistant from the centre point and orthogonal to the tangent)
    for (const [i, ring] of g.rings.entries()) { const s = (i / 8) * 40, c0 = g.centre[Math.round(s)] ?? g.centre[40], tan = [g.centre[Math.min(40, Math.round(s) + 1)][0] - g.centre[Math.max(0, Math.round(s) - 1)][0], g.centre[Math.min(40, Math.round(s) + 1)][1] - g.centre[Math.max(0, Math.round(s) - 1)][1], g.centre[Math.min(40, Math.round(s) + 1)][2] - g.centre[Math.max(0, Math.round(s) - 1)][2]], tl = Math.hypot(tan[0], tan[1], tan[2]);
      for (const q of ring) { const d = [q[0] - c0[0], q[1] - c0[1], q[2] - c0[2]]; expect(Math.abs((d[0] * tan[0] + d[1] * tan[1] + d[2] * tan[2]) / tl)).toBeLessThan(0.15); } }
  });
  it("B to A: the approximation is the one-wire tip bend, and epsForBend inverts it", () => {
    expect(approxBendMm(base)).toBeCloseTo(tubeBend({ ...base, drive: [1, 0, 0, 0] }).tipLatMm, 9);
    const e = epsForBend(base, 13); expect(approxBendMm({ ...base, epsPct: e })).toBeCloseTo(13, 3); expect(e).toBeLessThan(4);
  });
  it("chain: one segment equals the single result; straight chains add their lengths; same-plane bends add their angles", () => {
    const d0: [number, number, number, number] = [0, 0, 0, 0], dE: [number, number, number, number] = [1, 0, 0, 0];
    const one = chainBend(base, [dE], 30), single = tubeBend({ ...base, drive: dE }, 30);
    expect(one.tipDistMm).toBeCloseTo(single.tipLatMm, 6); expect(one.tipHeightMm).toBeCloseTo(single.tipHeightMm, 6);
    expect(chainBend(base, [d0, d0, d0], 10).tipHeightMm).toBeCloseTo(330, 6);
    // two segments bending the same way: the second starts tilted, so the tip is further out than twice a single bend would be straight up
    const two = chainBend(base, [dE, dE], 30); expect(two.totalAngleDeg).toBeCloseTo(2 * single.angleDeg, 6);
    // arc length of the whole chain
    let len = 0; for (let i = 1; i < two.centre.length; i++) len += Math.hypot(two.centre[i][0] - two.centre[i - 1][0], two.centre[i][1] - two.centre[i - 1][1], two.centre[i][2] - two.centre[i - 1][2]);
    expect(len).toBeCloseTo(2 * single.effLenMm, 1);
    // a bend toward N after a bend toward E leaves the plane (z becomes non-zero)
    const out = chainBend(base, [dE, [0, 1, 0, 0]], 30); expect(Math.abs(out.centre[out.centre.length - 1][2])).toBeGreaterThan(1);
  });
});
