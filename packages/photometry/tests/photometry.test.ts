import { describe, it, expect } from "vitest";
import { beamDistribution, tableDistribution, parseIes, candelaFromLux1m, candelaFromFlux, fluxFromCandela, illuminance, dimmer, cctToXY, xyToXYZ, mixEmitters, toDisplay, xyzToLinear, ev100, evForLux, exposeLux, toneMap } from "../src/index";

const within = (a: number, b: number, tol = 0.1) => Math.abs(a - b) / b <= tol;

describe("distribution", () => {
  it("hits 50% at beam/2 and 10% at field/2", () => {
    const d = beamDistribution({ beamAngleDeg: 20, fieldAngleDeg: 40 });
    expect(d.at(0)).toBe(1); expect(d.at(10)).toBeCloseTo(0.5, 6); expect(d.at(20)).toBeCloseTo(0.1, 6);
  });
  it("spot falls steeper than wash", () => {
    const s = beamDistribution({ beamAngleDeg: 30, beamType: "spot" }), w = beamDistribution({ beamAngleDeg: 30, beamType: "wash" });
    expect(s.at(15 * 1.3)).toBeCloseTo(0.1, 6); expect(w.at(15 * 2)).toBeCloseTo(0.1, 6);
    expect(s.at(25)).toBeLessThan(w.at(25));
  });
  it("solid angle lies between the half-power cone and the 10% cone", () => {
    const d = beamDistribution({ beamAngleDeg: 6, fieldAngleDeg: 12 }), cone = (deg: number) => 2 * Math.PI * (1 - Math.cos((deg * Math.PI) / 180));
    expect(d.solidAngle).toBeGreaterThan(cone(3) * 0.5); expect(d.solidAngle).toBeLessThan(cone(6));
  });
  it("reads IES and prefers it as a table", () => {
    const ies = "IESNA:LM-63-2002\nTILT=NONE\n1 1000 1 5 1 1 1 -2 0 0\n1 1 100\n0 10 20 30 90\n0\n1000 500 100 10 0\n";
    const r = parseIes(ies)!; expect(r.anglesDeg).toEqual([0, 10, 20, 30, 90]); expect(r.distribution.at(10)).toBeCloseTo(0.5, 6);
    expect(tableDistribution([0, 90], [1, 0]).at(45)).toBeCloseTo(0.5, 6);
  });
});

describe("intensity", () => {
  // ARRI L7-C Plus 3200K (maker values, ARRI 2024 spec): 45° = 13,400 lx@1m, 12° = 116,000 lx@1m
  const cases: Array<[string, number, number]> = [["45°", 45, 13400], ["12°", 12, 116000]];
  for (const [n, deg, lux1] of cases) it(`reproduces L7-C Plus ${n} lux at 1, 3, 5 m and at the beam edge`, () => {
    const d = beamDistribution({ beamAngleDeg: deg, beamType: "wash" }), cd = candelaFromLux1m(lux1);
    expect(within(illuminance(cd, d, 1, 0), lux1, 0.1)).toBe(true);
    expect(within(illuminance(cd, d, 3, 0), lux1 / 9, 0.1)).toBe(true);
    expect(within(illuminance(cd, d, 5, 0), lux1 / 25, 0.1)).toBe(true);
    expect(within(illuminance(cd, d, 1, deg / 2), lux1 * 0.5, 0.1)).toBe(true);
  });
  it("flux ↔ candela round-trips and incidence cos applies", () => {
    const d = beamDistribution({ beamAngleDeg: 40, beamType: "wash" }), cd = candelaFromFlux(5000, d);
    expect(fluxFromCandela(cd, d)).toBeCloseTo(5000, 6);
    expect(illuminance(cd, d, 2, 0, 60)).toBeCloseTo(illuminance(cd, d, 2, 0, 0) * 0.5, 6); expect(illuminance(cd, d, 2, 0, 100)).toBe(0);
  });
});

describe("dimmer and colour", () => {
  it("curves", () => { expect(dimmer(0.5, "square")).toBe(0.25); expect(dimmer(0.5, { measured: [[0, 0], [0.5, 10], [1, 100]] })).toBeCloseTo(0.1, 6); });
  it("CCT: 6500 K near D65, 3200 K warm", () => {
    const d65 = cctToXY(6500); expect(d65[0]).toBeCloseTo(0.3135, 2); expect(d65[1]).toBeCloseTo(0.3237, 2);
    const t = cctToXY(3200); expect(t[0]).toBeCloseTo(0.4234, 2); expect(t[1]).toBeCloseTo(0.3990, 2);
  });
  it("D65 white maps to ~white in sRGB and P3", () => {
    const xyz = xyToXYZ([0.3127, 0.329], 1);
    for (const g of ["srgb", "p3"] as const) { const l = xyzToLinear(xyz, g); l.forEach((v) => expect(v).toBeCloseTo(1, 1)); }
  });
  it("emitter mix and display clip keep non-negative values", () => {
    const y = mixEmitters([{ xy: [0.64, 0.33], full: 100 }, { xy: [0.3, 0.6], full: 300 }], [1, 0]); expect(y[1]).toBeCloseTo(100, 6);
    const c = toDisplay(y, 0.01); c.linear.forEach((v) => { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); });
  });
});

describe("exposure", () => {
  it("EV100 and 18% grey calibration", () => {
    expect(ev100(1, 1, 100)).toBe(0); expect(ev100(8, 1 / 125, 100)).toBeCloseTo(Math.log2(64 * 125), 6);
    const e = 1000; expect(exposeLux(e, 0.18, evForLux(e))).toBeCloseTo(0.18, 6);
  });
  it("tone map is monotonic and bounded", () => { let p = -1; for (const x of [0, 0.01, 0.18, 1, 4, 100]) { const y = toneMap(x, "aces"); expect(y).toBeGreaterThanOrEqual(p); expect(y).toBeLessThanOrEqual(1); p = y; } });
});
