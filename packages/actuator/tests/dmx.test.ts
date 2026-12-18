import { describe, it, expect } from "vitest";
import { wiresToMainSelect, packFrames, packChannels5 } from "../src/dmx";
describe("DMX 5ch packing (provisional layout)", () => {
  it("one wire gives strength and a quarter-turn direction per bearing", () => {
    expect(wiresToMainSelect(1, 0, 0, 0)).toEqual({ main: 1, select: 0 });
    expect(wiresToMainSelect(0, 1, 0, 0).select).toBeCloseTo(0.25, 6);
    expect(wiresToMainSelect(0, 0, 1, 0).select).toBeCloseTo(0.5, 6);
    expect(wiresToMainSelect(0, 0, 0, 1).select).toBeCloseTo(0.75, 6);
  });
  it("opposite wires cancel, and strength is capped at 1", () => {
    expect(wiresToMainSelect(1, 0, 1, 0).main).toBe(0);
    expect(wiresToMainSelect(1, 1, 0, 0).main).toBe(1);
  });
  it("not armed writes zeros only (no current); armed packs R,G,B,Main,Select per unit", () => {
    const d = Float32Array.from([1, 0, 0, 0, 0, 1, 0, 0]);
    const off = packFrames(d, { armed: false }).get(1)!; expect(off.every((v) => v === 0)).toBe(true);
    const on = packFrames(d, { armed: true, led: 0.5 }).get(1)!;
    expect(Array.from(on.slice(0, 10))).toEqual([128, 128, 128, 255, 0, 128, 128, 128, 255, 64]);
  });
  it("102 units fill a universe and the next unit goes to the next one", () => {
    const d = new Float32Array(103 * 4).fill(0); d[102 * 4] = 1;
    const f = packFrames(d, { armed: true, firstUniverse: 7 });
    expect([...f.keys()]).toEqual([7, 8]); expect(f.get(8)![3]).toBe(255); expect(f.get(7)![509]).toBe(0);
  });
  it("packChannels5 clamps", () => { expect(Array.from(packChannels5(-1, 300, 1, 2, 3))).toEqual([0, 255, 1, 2, 3]); });
});
