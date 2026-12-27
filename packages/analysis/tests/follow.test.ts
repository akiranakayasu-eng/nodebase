import { describe, expect, it } from "vitest";
import { calmDelay, createCalmRow, createGlide, createOneEuro, createSnapFollower, groupedDistance, twoPointFit, type SnapOptions } from "../src";

const O: SnapOptions = { enter: 20, leave: 30, margin: 3, hold: 0.15, blend: 0.25 }, C = [{ id: "a", values: [0, 0] }, { id: "b", values: [90, 90] }];
const dist = (a: ArrayLike<number>, b: ArrayLike<number>) => groupedDistance(a, b, [0, 0]);
/** Runs a path of live rows at 60 steps a second and returns everything shown. */
const run = (path: (t: number) => number[], sec: number, on: (t: number) => boolean = () => true, o = O) => { const f = createSnapFollower(), out = []; for (let i = 0; i <= sec * 60; i++) { const t = i / 60; out.push({ t, live: path(t), ...f.step(t, path(t), C, dist, o, on(t)) }); } return out; };
const biggestJump = (r: { values: number[] }[]) => Math.max(...r.slice(1).map((x, i) => Math.max(...x.values.map((v, k) => Math.abs(v - r[i].values[k])))));

describe("one euro filter", () => {
  it("steadies a still noisy value and keeps up with a fast one", () => {
    const f = createOneEuro(), o = { minCutoff: 1, beta: 0.05 }; let worst = 0; for (let i = 0; i < 120; i++) { const v = f.step(i / 30, [i % 2 ? 2 : -2], o)[0]; if (i > 60) worst = Math.max(worst, Math.abs(v)); } expect(worst).toBeLessThan(1);
    const g = createOneEuro(); let lag = 0; for (let i = 0; i < 30; i++) lag = i * 10 - g.step(i / 30, [i * 10], o)[0]; expect(lag).toBeLessThan(15);
  });
});
describe("a calm row, drawn through a glide", () => {
  let seed = 3; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
  /** 30 readings, 60 drawn frames a second. */
  const go = (f: (t: number) => number, w: number, sec = 4) => { const c = createCalmRow(), g = createGlide(), out: { t: number; v: number }[] = []; for (let i = 0; i < sec * 60; i++) { const t = i / 60; if (i % 2 === 0) c.push(t, [f(t)], w); out.push({ t, v: g.step(t, c.at(), w)[0] }); } return out; };
  const rms = (v: number[]) => Math.sqrt(v.reduce((s, x) => s + x * x, 0) / v.length), late = (o: { t: number; v: number }[]) => o.filter((x) => x.t > 1).map((x) => x.v);
  /** How uneven the movement is from drawn frame to drawn frame. */
  const jerky = (v: number[]) => rms(v.slice(2).map((x, i) => x - 2 * v[i + 1] + v[i]));
  it("0 leaves the readings as they are; longer is steadier", () => { const c = createCalmRow(), g = createGlide(); expect(c.at()).toEqual([]); c.push(0, [1, 2], 0); c.push(0.1, [5, -30], 0); expect(c.at()).toEqual([5, -30]); g.step(0, [1], 0); expect(g.step(0.01, [9], 0)).toEqual([9]);
    const w = [0, 0.1, 0.3, 0.6].map((q) => rms(late(go(() => 40 + 12 * rnd(), q)).map((v) => v - 40))); expect(w[1]).toBeLessThan(w[0]); expect(w[2]).toBeLessThan(w[1] * 0.7); expect(w[3]).toBeLessThan(w[2]); expect(w[2]).toBeLessThan(w[0] * 0.3); });
  it("no steps between the readings: at 0.3 s the movement is at least 25 times more even than the readings, still and moving", () => {
    for (const f of [() => 40, (t: number) => 40 + 30 * Math.sin(t * 3)]) { const n = (t: number) => f(t) + 12 * rnd(); expect(jerky(late(go(n, 0.3)))).toBeLessThan(jerky(late(go(n, 0))) / 25); } });
  it("one stray reading does nothing; a real jump comes through at the next reading", () => { const o = go((t) => (Math.abs(t - 2) < 0.01 ? 90 : 40 + rnd()), 0.3); expect(Math.max(...o.map((x) => x.v))).toBeLessThan(42);
    const c = createCalmRow(); for (let i = 0; i < 9; i++) c.push(i / 30, [0], 0.05); c.push(0.3, [50], 0.05); expect(c.at()[0]).toBeCloseTo(0); c.push(0.333, [52], 0.05); expect(c.at()[0]).toBeGreaterThan(20); });
  it("a fast movement comes out about as late as told, and a value that stands still is met", () => { for (const w of [0.2, 0.3, 0.5]) { const o = go((t) => Math.min(80, Math.max(10, 10 + (t - 1) * 200)), w), half = o.find((x) => x.v >= 45)!.t - 1.175; expect(Math.abs(half - calmDelay(w)), `${w}: ${half}`).toBeLessThan(0.05); expect(o[o.length - 1].v).toBeCloseTo(80, 0); } expect(calmDelay(0)).toBe(0); });
  it("uneven frame times change nothing in the glide; time going back or another row length starts afresh", () => { const a = createGlide(), b = createGlide(); a.step(0, [0], 0.3); b.step(0, [0], 0.3); a.step(0.05, [10], 0.3); for (const t of [0.01, 0.02, 0.05]) b.step(t, [10], 0.3); expect(b.step(0.06, [10], 0.3)[0]).toBeCloseTo(a.step(0.06, [10], 0.3)[0], 9);
    expect(a.step(0.01, [7], 0.3)).toEqual([7]); expect(a.step(0.02, [1, 2], 0.3)).toEqual([1, 2]); const c = createCalmRow(); c.push(1, [1], 0.3); c.push(0.5, [9], 0.3); expect(c.at()).toEqual([9]); c.push(0.6, [2, 3], 0.3); expect(c.at()).toEqual([2, 3]); c.reset(); expect(c.at()).toEqual([]); });
});
describe("snap follower", () => {
  it("follows as it is while nothing is near, or while switched off", () => {
    for (const x of run((t) => [45 + 3 * Math.sin(t), 45], 1)) expect(x.values).toEqual(x.live);
    for (const x of run(() => [1, 1], 1, () => false)) { expect(x.values).toEqual([1, 1]); expect(x.id).toBeNull(); }
  });
  it("takes a near candidate only after the hold time and arrives after the blend time", () => {
    const r = run(() => [10, 10], 1), at = (t: number) => r.find((x) => x.t >= t - 1e-9)!;
    expect(at(0.1).id).toBeNull(); expect(at(0.2).id).toBe("a"); expect(at(0.5).values[0]).toBeCloseTo(0, 5);
  });
  it("does not flicker between enter and leave, and lets go beyond leave", () => {
    const r = run((t) => (t < 0.5 ? [15, 15] : t < 1 ? [25 + (Math.round(t * 60) % 2), 25] : [35, 35]), 1.5);
    expect(r.filter((x) => x.t > 0.3 && x.t < 1).every((x) => x.id === "a")).toBe(true); expect(r.at(-1)!.id).toBeNull(); expect(r.at(-1)!.values).toEqual([35, 35]);
    expect(r.slice(1).filter((x, i) => x.id !== r[i].id)).toHaveLength(2);
  });
  it("never jumps: entering, leaving, going straight to another, switching the mode in the middle of a move", () => {
    expect(biggestJump(run((t) => (t < 0.5 ? [15, 15] : [15 + (t - 0.5) * 60, 15 + (t - 0.5) * 60]), 2))).toBeLessThan(8);
    expect(biggestJump(run(() => [18, 18], 1, (t) => t < 0.3 || t > 0.4))).toBeLessThan(4);
  });
  it("two candidates nearly as near: undecided, so it follows", () => {
    const f = createSnapFollower(), two = [{ id: "x", values: [0, 0] }, { id: "y", values: [4, 0] }]; let s; for (let i = 0; i < 60; i++) s = f.step(i / 60, [2, 0], two, dist, O, true); expect(s!.id).toBeNull();
  });
  it("a row that was lost and is back is joined without a jump", () => {
    const f = createSnapFollower(), o = { ...O, enter: 0 }; f.step(0, [40, 40], C, dist, o, false); expect(f.step(2, [70, 70], C, dist, o, false, true).values[0]).toBeCloseTo(40); expect(f.step(2.3, [70, 70], C, dist, o, false).values[0]).toBeCloseTo(70);
  });
  it("a group with many members does not outweigh a small one; unused members are left out", () => {
    expect(groupedDistance([10, 10, 10, 0], [0, 0, 0, 0], ["f", "f", "f", "t"])).toBeCloseTo(Math.sqrt(50)); expect(groupedDistance([10, 0], [0, 0], [0, 1], [false, true])).toBe(0); expect(groupedDistance([1], [0], [0], [false])).toBe(Infinity);
  });
  it("two-point fit: gain and offset, or the offset alone when the span is noise", () => {
    expect(twoPointFit(20, 0, 80, 90, 15)).toEqual({ gain: 1.5, offset: -30 }); expect(twoPointFit(20, 0, 25, 90, 15)).toEqual({ gain: 1, offset: -20 });
  });
});
