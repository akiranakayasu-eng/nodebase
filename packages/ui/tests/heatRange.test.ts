import { describe, it, expect } from "vitest";
import { holdRange, type HeatRange } from "../src/HeatChart";
const fresh = (): HeatRange => ({ lo: 0, hi: 1, flat: true, C: -1, R: 0 });
const step = (h: HeatRange, rr: [number, number], C = 10, R = 50) => { const flat = !(rr[1] > rr[0] + 1e-12); holdRange(h, rr, flat, flat ? rr[0] - 0.5 : rr[0], flat ? rr[0] + 0.5 : rr[1], C, R); };
describe("HeatChart colour range hold", () => {
  it("does not shrink when a peak leaves the window, so drawn columns keep their colour", () => {
    const h = fresh(); step(h, [0, 1], 10, 30); step(h, [0, 1], 10, 31); const base = { lo: h.lo, hi: h.hi };
    step(h, [0, 5], 10, 32); const wide = { lo: h.lo, hi: h.hi }; expect(wide.hi).toBeGreaterThan(5);
    step(h, [0, 1], 10, 33); step(h, [0, 1], 10, 34); expect({ lo: h.lo, hi: h.hi }).toEqual(wide); expect(wide.lo).toBeLessThanOrEqual(base.lo);
  });
  it("does not move while the signal stays inside the range", () => {
    const h = fresh(); step(h, [0, 1], 10, 30); step(h, [0, 1], 10, 31); const r = { lo: h.lo, hi: h.hi };
    for (let i = 0; i < 20; i++) step(h, [0.1 + i * 0.01, 0.9], 10, 32 + i); expect({ lo: h.lo, hi: h.hi }).toEqual(r);
  });
  it("replaces a first flat range, and restarts when the channel count or the history restarts", () => {
    const h = fresh(); step(h, [3, 3], 10, 5); expect(h.hi - h.lo).toBeCloseTo(1); step(h, [0, 8], 10, 6); expect([h.lo, h.hi]).toEqual([0, 8]);
    step(h, [0, 2], 12, 7); expect([h.lo, h.hi]).toEqual([0, 2]); step(h, [-1, 1], 12, 3); expect([h.lo, h.hi]).toEqual([-1, 1]);
  });
});
