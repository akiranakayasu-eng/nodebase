import { describe, it, expect } from "vitest";
import { detectPeriod, autoWindow, niceTicks, statsOf, risingTrigger, lastRising, foldByPeriod, robustRange, triggerStart, risingCrossings } from "../src";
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
  it("folds a periodic signal into aligned cycles and a mean that matches", () => {
    const x = sine(2, 44, 1320, 0.7); const per = detectPeriod(x, 44)!; const f = foldByPeriod(x, per.samples)!;
    expect(f.cycles.length).toBeGreaterThanOrEqual(8); expect(f.mean.length).toBe(f.points);
    const dev = Math.max(...f.cycles.map((c) => Math.max(...c.map((v, j) => Math.abs(v - f.mean[j])))));
    expect(dev).toBeLessThan(0.1); // cycles line up: the trigger makes the motion stand still
    expect(foldByPeriod(sine(2, 44, 30), 22)).toBeNull(); // too short for 2 cycles
    expect(lastRising([-1, 1, -1, 1], 0)).toBe(3);
  });
  it("robust range ignores a single outlier", () => {
    const v = Array.from({ length: 200 }, (_, i) => Math.sin(i / 5)); v[100] = 1000;
    const [a, b] = robustRange(v)!; expect(b).toBeLessThan(2); expect(a).toBeGreaterThan(-2); expect(robustRange([NaN])).toBeNull();
  });
  it("cycles do not drift even when the period estimate is 3 % off", () => {
    const x = sine(2, 44, 1320, 0.3); const f = foldByPeriod(x, (44 / 2) * 1.03)!;
    const dev = Math.max(...f.cycles.map((c) => Math.max(...c.map((v, j) => Math.abs(v - f.mean[j])))));
    expect(dev).toBeLessThan(0.05);
  });
  it("trigger start lands on a rising crossing and leaves room for the window", () => {
    const x = sine(2, 44, 1000); const a = triggerStart(x, 88); expect(a).toBeGreaterThan(0); expect(a + 88).toBeLessThanOrEqual(1000);
    expect(x[a - 1]).toBeLessThan(0.1); expect(x[a]).toBeGreaterThanOrEqual(-0.01); expect(triggerStart(new Array(50).fill(1), 88)).toBe(-1);
    expect(risingCrossings([-1, 1, -1, 1], 0).length).toBe(2);
  });
});
