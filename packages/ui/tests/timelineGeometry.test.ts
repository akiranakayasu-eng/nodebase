import { describe, expect, it } from "vitest";
import { clampPps, clock, fit, rulerTicks, timeToX, xToTime, zoomAt } from "../src/timelineGeometry";

describe("timeline geometry", () => {
  it("time <-> x round trips", () => { const v = { pxPerSec: 40, scroll: 3 }; expect(xToTime(v, timeToX(v, 7.25))).toBeCloseTo(7.25); });
  it("zoom keeps the time under the pointer fixed", () => {
    const v = { pxPerSec: 40, scroll: 5 }, t = xToTime(v, 200), z = zoomAt(v, 2, 200);
    expect(xToTime(z, 200)).toBeCloseTo(t); expect(z.pxPerSec).toBe(80);
  });
  it("zoom is clamped", () => { expect(clampPps(1e9)).toBe(2000); expect(clampPps(0)).toBe(2); expect(zoomAt({ pxPerSec: 2000, scroll: 0 }, 5, 10).pxPerSec).toBe(2000); });
  it("fit shows the whole duration", () => { const v = fit(60, 616); expect(timeToX(v, 60)).toBeLessThan(616); expect(v.scroll).toBe(0); });
  it("ruler ticks are nice and at least minPx apart, at every zoom", () => {
    for (const pps of [2, 7, 40, 133, 600, 2000]) {
      const v = { pxPerSec: pps, scroll: 1.3 }, ts = rulerTicks(v, 800);
      expect(ts.length).toBeGreaterThan(0);
      for (let i = 1; i < ts.length; i++) expect((ts[i].t - ts[i - 1].t) * pps).toBeGreaterThanOrEqual(63.9);
    }
  });
  it("clock has a fixed width", () => { expect(clock(0)).toBe("0:00.0"); expect(clock(75.26)).toBe("1:15.3"); expect(clock(9.04, 2)).toBe("0:09.04"); });
});
