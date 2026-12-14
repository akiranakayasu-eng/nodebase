import { describe, it, expect } from "vitest";
import { detectPeriod, autoWindow, niceTicks, statsOf, risingTrigger } from "../src";
const sine = (hz: number, rate: number, n: number, ph = 0) => Array.from({ length: n }, (_, i) => Math.sin(2 * Math.PI * hz * (i / rate) + ph));
describe("analysis", () => {
  it("detects the period of sines, to within 2 %", () => {
    for (const hz of [0.5, 1, 2.5, 4]) { const p = detectPeriod(sine(hz, 44, 1320), 44); expect(p).not.toBeNull(); expect(Math.abs(p!.hz - hz) / hz).toBeLessThan(0.02); expect(p!.strength).toBeGreaterThan(0.8); }
  });
  it("is robust to an offset and to a square wave", () => {
    const sq = Array.from({ length: 1320 }, (_, i) => 5 + (Math.floor(i / 11) % 2 ? 1 : -1)); // period 22 samples = 2 Hz
    const p = detectPeriod(sq, 44); expect(Math.abs(p!.hz - 2)).toBeLessThan(0.1);
  });
  it("returns null for flat, short, noisy or NaN data", () => {
    expect(detectPeriod(new Array(500).fill(3), 44)).toBeNull();
    expect(detectPeriod([1, 2, 3], 44)).toBeNull();
    let s = 1; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    expect(detectPeriod(Array.from({ length: 1320 }, rnd), 44)).toBeNull();
    expect(detectPeriod([1, NaN, 2, 3, 4, 5, 6, 7, 8, 9, 1, 2, 3, 4, 5, 6, 7, 8], 44)).toBeNull();
  });
  it("auto window shows about 4 periods on a 1-2-5 step", () => { expect(autoWindow(1)).toBe(5); expect(autoWindow(0.25)).toBe(2); expect(autoWindow(5)).toBe(20); expect(autoWindow(100)).toBe(60); });
  it("nice ticks use 1-2-5 steps", () => { expect(niceTicks(0, 10, 5)).toEqual([0, 2, 4, 6, 8, 10]); expect(niceTicks(-1, 1, 4)).toEqual([-1, -0.5, 0, 0.5, 1]); });
  it("stats skip NaN, trigger finds rising crossing", () => { expect(statsOf([1, NaN, 3], 0, 2)).toEqual({ min: 1, max: 3, mean: 2, rms: Math.sqrt(5) }); expect(risingTrigger([-1, -0.5, 0.2, 1], 0)).toBe(2); expect(risingTrigger([1, 2], 0)).toBe(-1); });
});
