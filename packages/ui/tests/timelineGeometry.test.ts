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

import { rulerGrid, timecode, ppsToSlider, sliderToPps, MIN_PPS, MAX_PPS } from "../src/timelineGeometry";
describe("timeline geometry (Vezér-style ruler)", () => {
  it("rulerGrid has 4 minor ticks between two majors", () => {
    const g = rulerGrid({ pxPerSec: 40, scroll: 0 }, 600), maj = g.filter((k) => k.major);
    expect(maj.length).toBeGreaterThan(2); const between = g.filter((k) => !k.major && k.t > maj[0].t && k.t < maj[1].t).length; expect(between).toBe(4);
  });
  it("timecode is MM:SS:FF with the frame count of the composition", () => { expect(timecode(0, 30)).toBe("00:00:00"); expect(timecode(3.5, 30)).toBe("00:03:15"); expect(timecode(61, 25)).toBe("01:01:00"); expect(timecode(-4, 30)).toBe("00:00:00"); });
  it("the zoom slider maps to pixels per second and back", () => { expect(sliderToPps(0)).toBeCloseTo(MIN_PPS); expect(sliderToPps(1)).toBeCloseTo(MAX_PPS); for (const x of [0.1, 0.5, 0.9]) expect(ppsToSlider(sliderToPps(x))).toBeCloseTo(x, 6); });
});

import { overviewResize } from "../src/timelineGeometry";
describe("overviewResize (drag an end of the overview window)", () => {
  const v = { pxPerSec: 100, scroll: 2 }; // 400 px wide: shows 2 s … 6 s of a 10 s composition
  it("dragging the end outward shows more time and keeps the start", () => {
    const n = overviewResize(v, 400, 10, "end", 10); expect(n.scroll).toBeCloseTo(2); expect(400 / n.pxPerSec).toBeCloseTo(8);
  });
  it("dragging the start inward shows less time and keeps the end", () => {
    const n = overviewResize(v, 400, 10, "start", 4); expect(n.scroll).toBeCloseTo(4); expect(n.scroll + 400 / n.pxPerSec).toBeCloseTo(6);
  });
  it("never leaves 0…duration and never collapses", () => {
    const a = overviewResize(v, 400, 10, "start", -5); expect(a.scroll).toBe(0);
    const b = overviewResize(v, 400, 10, "end", 2); expect(Number.isFinite(b.pxPerSec)).toBe(true); expect(400 / b.pxPerSec).toBeGreaterThan(0); expect(b.scroll).toBeCloseTo(2);
  });
});
