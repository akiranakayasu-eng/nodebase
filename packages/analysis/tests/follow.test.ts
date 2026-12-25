import { describe, expect, it } from "vitest";
import { createOneEuro, createSnapFollower, groupedDistance, twoPointFit, type SnapOptions } from "../src";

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
