import { describe, it, expect } from "vitest";
import { hillsAt, hillsSpeed, sampleValue, editComposition } from "../src";
import type { ValueTrack, Composition } from "../src";

const tr = (keys: ValueTrack["keys"]): ValueTrack => ({ id: "a", kind: "value", name: "a", enabled: true, target: "a", keys });
describe("speed hills", () => {
  it("no hills = one smooth hill over the segment: starts and ends at rest, half way at half time", () => {
    expect(hillsAt(undefined, 0)).toBe(0); expect(hillsAt(undefined, 1)).toBe(1); expect(hillsAt(undefined, 0.5)).toBeCloseTo(0.5, 9);
    expect(hillsAt([{ at: 0.5, width: 1 }], 0.25)).toBeCloseTo(10 * 0.25 ** 3 - 15 * 0.25 ** 4 + 6 * 0.25 ** 5, 9);
    expect(hillsSpeed(undefined, 0.5)).toBeCloseTo(1.875, 3); expect(hillsSpeed(undefined, 0.001)).toBeLessThan(0.01);
  });
  it("never goes back, whatever the hills (several, early, cut by the ends)", () => {
    for (const hs of [[{ at: 0.2, width: 0.3 }, { at: 0.55, width: 0.3, weight: 0.6 }, { at: 0.85, width: 0.25, weight: 0.3 }], [{ at: 0.3, width: 0.6 }], [{ at: 0, width: 1 }], [{ at: 0.9, width: 2, weight: 3 }]]) {
      let prev = 0; for (let i = 0; i <= 200; i++) { const p = hillsAt(hs, i / 200); expect(p).toBeGreaterThanOrEqual(prev - 1e-12); prev = p; }
      expect(hillsAt(hs, 1)).toBe(1);
    }
  });
  it("an early hill is ahead of the plain one; several hills have several speed peaks", () => {
    expect(hillsAt([{ at: 0.3, width: 0.6 }], 0.4)).toBeGreaterThan(hillsAt(undefined, 0.4));
    const hs = [{ at: 0.2, width: 0.3 }, { at: 0.7, width: 0.3 }]; expect(hillsSpeed(hs, 0.45)).toBeLessThan(0.05); expect(hillsSpeed(hs, 0.2)).toBeGreaterThan(1); expect(hillsSpeed(hs, 0.7)).toBeGreaterThan(1);
  });
  it("a track segment with interp hills uses them; unusable hills fall back", () => {
    const t = tr([{ t: 0, v: 0, interp: "hills", hills: [{ at: 0.3, width: 0.6 }] }, { t: 2, v: 90 }]);
    expect(sampleValue(t, 0.8)).toBeCloseTo(90 * hillsAt([{ at: 0.3, width: 0.6 }], 0.4), 9);
    expect(sampleValue(tr([{ t: 0, v: 0, interp: "hills", hills: [{ at: 0.5, width: 0 }] }, { t: 2, v: 90 }]), 1)).toBeCloseTo(45, 9);
  });
});
describe("via keys", () => {
  const keys = (interp?: "hills"): ValueTrack["keys"] => [{ t: 0, v: 0, ...(interp ? { interp } : {}) }, { t: 1, v: 30, via: true }, { t: 2, v: 10 }];
  it("passes through the via key and does not stop there", () => {
    const t = tr(keys()); expect(sampleValue(t, 1)).toBeCloseTo(30, 9); expect(sampleValue(t, 0)).toBe(0); expect(sampleValue(t, 2)).toBe(10);
    const plain = tr([{ t: 0, v: 0 }, { t: 1, v: 30 }, { t: 2, v: 10 }]); expect(sampleValue(plain, 0.5)).toBeCloseTo(15, 9); expect(sampleValue(t, 0.5)).not.toBeCloseTo(15, 3);
  });
  it("never overshoots the keys", () => { const t = tr(keys()); for (let i = 0; i <= 200; i++) { const v = sampleValue(t, i / 100)!; expect(v).toBeGreaterThanOrEqual(-1e-9); expect(v).toBeLessThanOrEqual(30 + 1e-9); } });
  it("the easing of the anchor spans the whole run: with hills the via value is reached where the progress reaches it", () => {
    const t = tr(keys("hills")); expect(sampleValue(t, 1)).toBeCloseTo(30, 9); expect(sampleValue(t, 0.2)!).toBeLessThan(sampleValue(tr(keys()), 0.2)!);
    const early = tr([{ t: 0, v: 0, interp: "hills", hills: [{ at: 0.3, width: 0.6 }] }, { t: 1, v: 30, via: true }, { t: 2, v: 10 }]); expect(sampleValue(early, 0.4)!).toBeGreaterThan(sampleValue(t, 0.4)!);
  });
  it("a via flag on the first or last key is ignored; a step anchor holds key values", () => {
    expect(sampleValue(tr([{ t: 0, v: 5, via: true }, { t: 1, v: 9, via: true }]), 0.5)).toBeCloseTo(7, 9);
    expect(sampleValue(tr([{ t: 0, v: 0, interp: "step" }, { t: 1, v: 30, via: true }, { t: 2, v: 10 }]), 1.5)).toBe(30);
  });
  it("the key edit sets and clears hills and via", () => {
    const c: Composition = { id: "c", name: "c", duration: 2, tracks: [tr(keys())], cues: [] } as unknown as Composition;
    const c2 = editComposition(c, { type: "key", track: "a", index: 0, interp: "hills", hills: [{ at: 0.3, width: 0.6 }] }), k = (c2.tracks[0] as ValueTrack).keys;
    expect(k[0].hills).toEqual([{ at: 0.3, width: 0.6 }]); expect(k[1].via).toBe(true);
    const c3 = editComposition(c2, { type: "key", track: "a", index: 1, via: false }), c4 = editComposition(c3, { type: "key", track: "a", index: 0, hills: null });
    expect((c4.tracks[0] as ValueTrack).keys[1].via).toBeUndefined(); expect((c4.tracks[0] as ValueTrack).keys[0].hills).toBeUndefined();
  });
});
