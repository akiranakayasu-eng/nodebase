import { describe, it, expect } from "vitest";
import { plotRect, toWorld, toPixel, moodColor, provenanceSummary } from "../src/view";
describe("observe panel geometry (nothing moves when values change)", () => {
  it("plot area depends on panel size only; round-trips pixel <-> world", () => {
    for (const [w, h] of [[240, 200], [320, 240], [800, 600], [1600, 900]]) {
      const r = plotRect(w, h); expect(r.x).toBeGreaterThanOrEqual(0); expect(r.x + r.s).toBeLessThanOrEqual(w); expect(r.y + r.s).toBeLessThanOrEqual(h);
      const [px, py] = toPixel(0.25, 0.75, r), [wx, wy] = toWorld(px, py, r); expect(wx).toBeCloseTo(0.25); expect(wy).toBeCloseTo(0.75);
    }
  });
  it("mood colour and provenance summary", () => { expect(moodColor(0)).not.toBe(moodColor(1)); expect(provenanceSummary()).toContain("出典なし"); });
});
