import { describe, it, expect } from "vitest";
import { Smoother, mapRange, shape, quantize, Trigger, PeakHold, SpeedTracker, WindowMean, ZoneTracker, StillDetector, distance } from "../src";

describe("links", () => {
  it("smooths with different rise and fall times", () => {
    const s = new Smoother(); expect(s.step(0, 0.1, 1, 1)).toBe(0);
    const up = s.step(1, 0.1, 0.1, 2); expect(up).toBeGreaterThan(0.5); const dn = s.step(0, 0.1, 0.1, 2); expect(dn).toBeGreaterThan(up * 0.9); // slow fall
    const t = new Smoother(); t.step(0, 0.1, 0, 0); expect(t.step(5, 0.1, 0, 0)).toBe(5); // no smoothing
    const big = new Smoother(); big.step(0, 0.5, 1, 1); const a = big.step(1, 0.5, 1, 1); const c = new Smoother(); c.step(0, 0.25, 1, 1); c.step(1, 0.25, 1, 1); const d = c.step(1, 0.25, 1, 1); expect(d).toBeCloseTo(a, 5); // same for any step size
  });
  it("maps a range through a curve, clamps, inverts", () => {
    const o = { inLo: 0, inHi: 2, outLo: 10, outHi: 20 };
    expect(mapRange(1, o)).toBe(15); expect(mapRange(5, o)).toBe(20); expect(mapRange(-5, o)).toBe(10); expect(mapRange(5, { ...o, clamp: false })).toBeCloseTo(35, 5);
    expect(mapRange(0, { ...o, invert: true })).toBe(20); expect(mapRange(1, { ...o, curve: "ease-in" })).toBeCloseTo(12.5, 5); expect(mapRange(3, { ...o, inLo: 1, inHi: 1 })).toBe(10);
    for (const c of ["linear", "ease-in", "ease-out", "s-curve", "exp", "log"] as const) { expect(shape(0, c)).toBeCloseTo(0, 9); expect(shape(1, c)).toBeCloseTo(1, 9); expect(shape(0.5, c)).toBeGreaterThanOrEqual(0); }
    expect(mapRange(NaN, o)).toBe(10);
  });
  it("quantises to steps or to given levels", () => {
    expect(quantize(0.4, 5)).toBe(0.5); expect(quantize(0.1, 3)).toBe(0); expect(quantize(0.9, 1)).toBe(0); expect(quantize(7.2, 0, 0, 1, [0, 2, 4, 7, 9])).toBe(7);
  });
  it("triggers with hysteresis, hold and cooldown", () => {
    const t = new Trigger(); const run = (x: number, dt = 0.1, o = { on: 0.6, off: 0.4 }) => t.step(x, dt, o);
    expect(run(0.5).state).toBe(false); expect(run(0.7)).toEqual({ state: true, rise: true, fall: false }); expect(run(0.5).state).toBe(true); expect(run(0.3)).toEqual({ state: false, rise: false, fall: true }); expect(run(0.5).state).toBe(false);
    const h = new Trigger(); h.step(1, 0.1, { on: 0.5, hold: 1 }); expect(h.step(0, 0.5, { on: 0.5, hold: 1 }).state).toBe(true); expect(h.step(0, 0.6, { on: 0.5, hold: 1 }).fall).toBe(true);
    const c = new Trigger(); const o = { on: 0.5, cooldown: 1 }; expect(c.step(1, 0.1, o).rise).toBe(true); c.step(0, 0.1, o); expect(c.step(1, 0.5, o).rise).toBe(false); expect(c.step(1, 0.6, o).rise).toBe(true);
  });
  it("holds a peak then lets it fall", () => { const p = new PeakHold(); p.step(1, 0.1, 0.5, 2); expect(p.step(0, 0.3, 0.5, 2)).toBe(1); expect(p.step(0, 0.5, 0.5, 2)).toBeLessThan(1); expect(p.step(0, 5, 0.5, 2)).toBe(0); });
});
describe("features", () => {
  it("speed from positions, and a gap restarts it", () => {
    const s = new SpeedTracker(); expect(s.step([0, 0, 2], 0.1)).toBe(0); expect(s.step([0.3, 0, 2], 0.1)).toBeCloseTo(3, 5); expect(s.step(null, 0.1)).toBe(0); expect(s.step([5, 0, 2], 0.1)).toBe(0);
  });
  it("moving mean over a window", () => { const w = new WindowMean(); for (let i = 0; i < 10; i++) w.step(1, 0.1, 0.5); expect(w.step(1, 0.1, 0.5)).toBe(1); for (let i = 0; i < 12; i++) w.step(0, 0.1, 0.5); expect(w.step(0, 0.1, 0.5)).toBe(0); });
  it("zone enter / exit / dwell (corner order does not matter)", () => {
    const z = new ZoneTracker(); const Z = { x0: 1, z0: 3, x1: -1, z1: 1 };
    expect(z.step([0, 0, 0.5], 0.1, Z).inside).toBe(false); expect(z.step([0, 0, 2], 0.1, Z)).toMatchObject({ inside: true, enter: true, dwell: 0 }); expect(z.step([0, 0, 2], 0.5, Z)).toMatchObject({ enter: false, dwell: 0.5 }); expect(z.step([2, 0, 2], 0.1, Z)).toMatchObject({ inside: false, exit: true, dwell: 0 }); expect(z.step(null, 0.1, Z).inside).toBe(false);
  });
  it("still after staying quiet long enough", () => { const s = new StillDetector(); expect(s.step(0.01, 0.4, 0.1, 1)).toBe(false); expect(s.step(0.01, 0.7, 0.1, 1)).toBe(true); expect(s.step(0.5, 0.1, 0.1, 1)).toBe(false); });
  it("distance", () => { expect(distance([0, 0, 0], [3, 4, 0])).toBe(5); });
});

import { handFeatures as _hf, NO_HAND as _nh } from "../src";
describe("handFeatures", () => {
  it("open hand: present, mirrored x, openness high; missing landmarks -> NO_HAND", () => {
    const lm = Array.from({ length: 21 }, () => ({ x: 0.25, y: 0.6 })); lm[0] = { x: 0.25, y: 0.8 }; lm[9] = { x: 0.25, y: 0.6 }; [4, 8, 12, 16, 20].forEach((i, k) => { lm[i] = { x: 0.1 + k * 0.1, y: 0.1 }; });
    const f = _hf(lm); expect(f.present).toBe(1); expect(f.x).toBeCloseTo(0.75, 5); expect(f.openness).toBeGreaterThan(0.5); expect(_hf(lm, false).x).toBeCloseTo(0.25, 5); expect(_hf(null)).toBe(_nh);
  });
});
