import { describe, it, expect } from "vitest";
import { createEngine, Registry, type Graph, type NodeTypeDef } from "../../core/src";
import { actuatorPlugin, jointTip, legTip, packChannels4 } from "../src";

const constN = (v: number[]): NodeTypeDef => ({ type: "t.c", inputs: () => [], outputs: () => [{ name: "out", type: "bundle" }], params: [], evaluate: (c) => { c.outputs.out = Float32Array.from(v); } });
const eng = (type: string, port: string, v: number[], extra: Graph["edges"] = []) => {
  const g: Graph = { schemaVersion: 1, plugins: [], groups: [], assets: [], nodes: [{ id: "c", type: "t.c", pos: [0, 0], params: {} }, { id: "n", type, pos: [1, 0], params: type === "actuator.leg2" ? { maxMm1: 20, maxMm2: 20 } : {} }], edges: [{ from: ["c", "out"], to: ["n", port] }, ...extra] };
  const reg = new Registry(); reg.registerNodeType(constN(v)); reg.use(actuatorPlugin);
  const e = createEngine(g, reg, { dt: 1 / 44, seed: 1 }); e.tick(); return e;
};
describe("channels4 and legTip", () => {
  it("packChannels4", () => { const o = packChannels4(300, -5, 10, 128); expect(Array.from(o)).toEqual([255, 0, 10, 128]); });
  it("legTip", () => {
    const a = legTip([1, 0, 0], [0, 0, 0]), b = jointTip(1, 0, 0);
    expect(Math.abs(a[0] - b[0])).toBeLessThan(1e-6); expect(Math.abs(a[1] - b[1])).toBeLessThan(1e-6);
    const z = legTip([1, 1, 1], [1, 1, 1]); expect(Math.abs(z[0])).toBeLessThan(1e-4); expect(Math.abs(z[1])).toBeLessThan(1e-4);
  });
});
describe("spider8", () => {
  it("zero in, zero out", () => { const s = eng("actuator.spider8", "wires", new Array(48).fill(0)).output("n", "slots") as Float32Array; expect(s.length).toBe(64); expect(s.every((v) => v === 0)).toBe(true); });
  it("leg 3 segment 1 wire A", () => {
    const w = new Array(48).fill(0); w[3 * 6 + 3] = 255;
    const s = eng("actuator.spider8", "wires", w).output("n", "slots") as Float32Array;
    expect(s[(3 * 2 + 1) * 4]).toBe(255);
    expect(Array.from(s).filter((v) => v !== 0).length).toBe(1);
  });
});
describe("leg2", () => {
  it("broadcasts length 1 and N=5", () => {
    const g: Graph = { schemaVersion: 1, plugins: [], groups: [], assets: [], nodes: [{ id: "a", type: "t.a", pos: [0, 0], params: {} }, { id: "b", type: "t.b", pos: [0, 1], params: {} }, { id: "n", type: "actuator.leg2", pos: [1, 0], params: { maxMm1: 20, maxMm2: 20 } }], edges: [{ from: ["a", "out"], to: ["n", "j1a"] }, { from: ["b", "out"], to: ["n", "j2a"] }] };
    const mk = (type: string, v: number[]): NodeTypeDef => ({ ...constN(v), type });
    const reg = new Registry(); reg.registerNodeType(mk("t.a", [1])); reg.registerNodeType(mk("t.b", [0, 0, 0, 0, 0])); reg.use(actuatorPlugin);
    const e = createEngine(g, reg, { dt: 1 / 44, seed: 1 }); e.tick();
    expect((e.output("n", "tipX") as Float32Array).length).toBe(5);
  });
});
