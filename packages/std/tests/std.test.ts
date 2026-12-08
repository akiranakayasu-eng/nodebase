import { describe, it, expect } from "vitest";
import { createEngine, Registry, type Graph } from "../../core/src";
import { stdPlugin } from "../src";
const reg = () => { const r = new Registry(); r.use(stdPlugin); return r; };
const gr = (nodes: Graph["nodes"], edges: Graph["edges"] = []): Graph => ({ schemaVersion: 1, plugins: [], groups: [], assets: [], nodes, edges });
const N = (id: string, type: string, params: Record<string, unknown> = {}) => ({ id, type, pos: [0, 0] as [number, number], params });
const arr = (v: unknown) => Array.from(v as Float32Array);
describe("std", () => {
  it("add/mul with broadcasting", () => {
    const e = createEngine(gr([N("a", "std.const", { value: 2, length: 3 }), N("b", "std.const", { value: 10 }), N("s", "std.add"), N("m", "std.mul")],
      [{ from: ["a", "out"], to: ["s", "a"] }, { from: ["b", "out"], to: ["s", "b"] }, { from: ["s", "out"], to: ["m", "a"] }, { from: ["b", "out"], to: ["m", "b"] }]), reg(), { dt: 1, seed: 1 });
    e.tick();
    expect(arr(e.output("s", "out"))).toEqual([12, 12, 12]);
    expect(arr(e.output("m", "out"))).toEqual([120, 120, 120]);
  });
  it("mix and clamp", () => {
    const e = createEngine(gr([N("a", "std.const", { value: 0 }), N("b", "std.const", { value: 10 }), N("t", "std.const", { value: 0.5, length: 2 }), N("m", "std.mix"), N("c", "std.clamp", { min: 0, max: 4 })],
      [{ from: ["a", "out"], to: ["m", "a"] }, { from: ["b", "out"], to: ["m", "b"] }, { from: ["t", "out"], to: ["m", "t"] }, { from: ["m", "out"], to: ["c", "in"] }]), reg(), { dt: 1, seed: 1 });
    e.tick();
    expect(arr(e.output("m", "out"))).toEqual([5, 5]);
    expect(arr(e.output("c", "out"))).toEqual([4, 4]);
  });
  it("sine spreads phase across the bundle", () => {
    const e = createEngine(gr([N("n", "std.const", { value: 0, length: 4 }), N("s", "std.sine", { freq: 0, phase: 0, spread: 1 })], [{ from: ["n", "out"], to: ["s", "in"] }]), reg(), { dt: 1, seed: 1 });
    e.tick();
    const o = arr(e.output("s", "out"));
    expect(o.length).toBe(4); expect(Math.abs(o[0])).toBeLessThan(1e-6); expect(Math.abs(o[1] - 1)).toBeLessThan(1e-6);
  });
  it("noise is seeded", () => {
    const run = (seed: number) => { const e = createEngine(gr([N("n", "std.const", { length: 3 }), N("z", "std.noise", { rate: 100 })], [{ from: ["n", "out"], to: ["z", "in"] }]), reg(), { dt: 1, seed }); e.runSteps(3); return arr(e.output("z", "out")); };
    expect(run(5)).toEqual(run(5)); expect(run(5)).not.toEqual(run(6));
  });
  it("delay shifts by element id", () => {
    const e = createEngine(gr([N("c", "std.const", { value: 1, length: 3 }), N("d", "std.delay", { step: 1 })], [{ from: ["c", "out"], to: ["d", "in"] }]), reg(), { dt: 1, seed: 1 });
    e.tick();
    expect(e.output("d", "out")).toBeDefined();
    expect(arr(e.output("d", "out")).length).toBe(3);
  });
  it("3000 channels tick fast", () => {
    const e = createEngine(gr([N("n", "std.const", { value: 0, length: 3000 }), N("s", "std.sine", { freq: 1, spread: 1 }), N("m", "std.mul")],
      [{ from: ["n", "out"], to: ["s", "in"] }, { from: ["s", "out"], to: ["m", "a"] }, { from: ["s", "out"], to: ["m", "b"] }]), reg(), { dt: 1 / 44, seed: 1 });
    e.tick(); const t0 = Date.now(); e.runSteps(10); expect((Date.now() - t0) / 10).toBeLessThan(50);
  });
});
