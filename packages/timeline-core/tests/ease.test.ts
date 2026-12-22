import { describe, it, expect } from "vitest";
import { editComposition, sampleValue, easeAt, EASE_PRESETS, type ValueTrack, type Composition } from "../src";
const tr = (keys: ValueTrack["keys"]): ValueTrack => ({ id: "t", kind: "value", name: "t", enabled: true, target: "x", keys });
describe("bezier ease", () => {
  it("is exact at the ends and linear for (0,0,1,1)", () => { expect(easeAt([0, 0, 1, 1], 0.3)).toBeCloseTo(0.3, 5); expect(easeAt([0.42, 0, 0.58, 1], 0)).toBe(0); expect(easeAt([0.42, 0, 0.58, 1], 1)).toBe(1); });
  it("ease-in-out is slow at both ends and 0.5 in the middle", () => { const e = EASE_PRESETS["ease-in-out"]; expect(easeAt(e, 0.1)).toBeLessThan(0.1); expect(easeAt(e, 0.9)).toBeGreaterThan(0.9); expect(easeAt(e, 0.5)).toBeCloseTo(0.5, 5); });
  it("monotone in time for a monotone ease, and may overshoot", () => { let p = -1; for (let i = 0; i <= 50; i++) { const y = easeAt([0.25, 0.1, 0.25, 1], i / 50); expect(y).toBeGreaterThanOrEqual(p); p = y; } expect(Math.max(...Array.from({ length: 50 }, (_, i) => easeAt([0.3, 1.6, 0.7, 1], i / 50)))).toBeGreaterThan(1); });
  it("sampleValue uses the ease of the segment's first key; old keys stay linear", () => {
    const t = tr([{ t: 0, v: 0, interp: "bezier", ease: [0.42, 0, 0.58, 1] }, { t: 2, v: 10 }, { t: 4, v: 20 }]);
    expect(sampleValue(t, 0.5)!).toBeLessThan(2.5); expect(sampleValue(t, 3)).toBeCloseTo(15, 9); expect(sampleValue(t, 1)).toBeCloseTo(5, 5);
  });
  it("the key edit sets and clears the ease, and moving a key keeps it", () => {
    let c: Composition = { id: "c", name: "C", duration: 5, fps: 30, cues: [], tracks: [tr([{ t: 0, v: 0 }, { t: 2, v: 10 }])] };
    c = editComposition(c, { type: "key", track: "t", index: 0, interp: "bezier", ease: [0.42, 0, 0.58, 1] }); expect((c as { tracks: ValueTrack[] }).tracks[0].keys[0].ease).toEqual([0.42, 0, 0.58, 1]);
    c = editComposition(c, { type: "key", track: "t", index: 0, t: 0.5 }); expect((c as { tracks: ValueTrack[] }).tracks[0].keys[0]).toMatchObject({ t: 0.5, interp: "bezier", ease: [0.42, 0, 0.58, 1] });
    c = editComposition(c, { type: "key", track: "t", index: 0, interp: "linear", ease: null }); expect("ease" in (c as { tracks: ValueTrack[] }).tracks[0].keys[0]).toBe(false);
  });
});
