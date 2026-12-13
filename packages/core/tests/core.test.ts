import { describe, it, expect } from "vitest";
import { broadcast, convert, createEngine, loadGraph, saveGraph, Registry, type Graph, type NodeTypeDef } from "../src";

const num = [{ name: "out", type: "number" as const }];
const nodes: NodeTypeDef[] = [
  { type: "test.const", inputs: () => [], outputs: () => num, params: [{ name: "value", default: 0 }],
    evaluate: (c) => { c.outputs.out = c.params.value as number; } },
  { type: "test.add", inputs: () => [{ name: "a", type: "number", default: 0 }, { name: "b", type: "number", default: 0 }], outputs: () => num, params: [],
    evaluate: (c) => { c.outputs.out = (c.inputs.a as number) + (c.inputs.b as number); } },
  { type: "test.sine", inputs: () => [], outputs: () => num, params: [], timeDependent: true,
    evaluate: (c) => { c.outputs.out = Math.sin(c.time); } },
  { type: "test.rand", inputs: () => [], outputs: () => num, params: [], timeDependent: true,
    evaluate: (c) => { c.outputs.out = c.rng(); } },
];
const reg = () => { const r = new Registry(); nodes.forEach((n) => r.registerNodeType(n)); return r; };
const graph = (): Graph => ({
  schemaVersion: 2, plugins: [], groups: [], assets: [],
  nodes: [
    { id: "c1", type: "test.const", pos: [0, 0], params: { value: 2 } },
    { id: "c2", type: "test.const", pos: [0, 1], params: { value: 3 } },
    { id: "add", type: "test.add", pos: [1, 0], params: {} },
  ],
  edges: [{ from: ["c1", "out"], to: ["add", "a"] }, { from: ["c2", "out"], to: ["add", "b"] }],
});

describe("types", () => {
  it("converts", () => {
    expect(convert("bool", "number", true)).toBe(1);
    expect(Array.from(convert("number", "bundle", 5) as Float32Array)).toEqual([5]);
    expect(() => convert("string", "color", "x")).toThrow();
  });
  it("broadcasts", () => {
    const [a, b] = broadcast(Float32Array.of(2), Float32Array.of(1, 2, 3));
    expect(Array.from(a)).toEqual([2, 2, 2]); expect(Array.from(b)).toEqual([1, 2, 3]);
    expect(() => broadcast(Float32Array.of(1, 2), Float32Array.of(1, 2, 3))).toThrow();
  });
});
describe("engine", () => {
  it("converts a value to the input type of the port it is connected to (number → bundle)", () => {
    const r = reg();
    r.registerNodeType({ type: "test.bsum", inputs: () => [{ name: "a", type: "bundle", default: Float32Array.of(0) }], outputs: () => [{ name: "out", type: "bundle" }], params: [],
      evaluate: (c) => { c.outputs.out = c.inputs.a; } });
    const g = graph(); g.nodes.push({ id: "b", type: "test.bsum", pos: [2, 0], params: {} }); g.edges.push({ from: ["c1", "out"], to: ["b", "a"] });
    const e = createEngine(g, r, { dt: 1, seed: 1 }); e.tick();
    const v = e.output("b", "out") as Float32Array; expect(v instanceof Float32Array).toBe(true); expect(Array.from(v)).toEqual([2]);
  });
  it("evaluates in order", () => {
    const e = createEngine(graph(), reg(), { dt: 1 / 44, seed: 1 });
    e.tick();
    expect(e.output("add", "out")).toBe(5);
  });
  it("skips unchanged nodes and re-evaluates on change", () => {
    const e = createEngine(graph(), reg(), { dt: 1, seed: 1 });
    e.runSteps(5);
    expect(e.evalCount("add")).toBe(1);
    e.setParam("c1", "value", 10);
    e.tick();
    expect(e.output("add", "out")).toBe(13);
    expect(e.evalCount("add")).toBe(2);
  });
  it("is deterministic per seed", () => {
    const g = (): Graph => ({ ...graph(), nodes: [{ id: "r", type: "test.rand", pos: [0, 0], params: {} }], edges: [] });
    const run = (seed: number) => { const e = createEngine(g(), reg(), { dt: 1, seed }); e.runSteps(3); return e.output("r", "out"); };
    expect(run(1)).toBe(run(1));
    expect(run(1)).not.toBe(run(2));
  });
  it("reset restores the start", () => {
    const g: Graph = { ...graph(), nodes: [{ id: "r", type: "test.rand", pos: [0, 0], params: {} }], edges: [] };
    const e = createEngine(g, reg(), { dt: 1, seed: 7 });
    e.tick(); const first = e.output("r", "out");
    e.runSteps(4); e.reset(); e.tick();
    expect(e.output("r", "out")).toBe(first);
  });
  it("rejects cycles", () => {
    const g = graph(); g.edges.push({ from: ["add", "out"], to: ["c1", "x"] });
    expect(() => createEngine(g, reg(), { dt: 1, seed: 1 })).toThrow(/cycle/);
  });
});
describe("graph", () => {
  it("round-trips", () => {
    const s = saveGraph(graph());
    expect(saveGraph(loadGraph(s))).toBe(s);
  });
  it("keeps unregistered node types", () => {
    const g = graph(); g.nodes.push({ id: "zz", type: "other.thing", pos: [0, 0], params: { k: 1 }, missing: true });
    const e = createEngine(g, reg(), { dt: 1, seed: 1 }); e.tick();
    const back = loadGraph(saveGraph(g));
    expect(back.nodes.find((n) => n.id === "zz")?.type).toBe("other.thing");
  });
});
describe("engine errors", () => {
  it("a throwing node does not stop the others and its error is reported", () => {
    const r = new Registry();
    r.registerNodeType({ type: "t.bad", inputs: () => [], outputs: () => [], params: [], timeDependent: true, evaluate: () => { throw new Error("boom"); } });
    r.registerNodeType(nodes[0]);
    const g: Graph = { schemaVersion: 2, plugins: [], groups: [], assets: [], edges: [], nodes: [{ id: "b", type: "t.bad", pos: [0, 0], params: {} }, { id: "c", type: "test.const", pos: [0, 0], params: { value: 4 } }] };
    const e = createEngine(g, r, { dt: 1, seed: 1 }); e.runSteps(2);
    expect(e.output("c", "out")).toBe(4); expect(e.errors().get("b")).toBe("boom");
  });
});
describe("param defaults", () => {
  it("fills missing params from the node type", () => {
    const r = new Registry(); r.registerNodeType(nodes[0]);
    const g: Graph = { schemaVersion: 2, plugins: [], groups: [], assets: [], edges: [], nodes: [{ id: "c", type: "test.const", pos: [0, 0], params: {} }] };
    const e = createEngine(g, r, { dt: 1, seed: 1 }); e.tick();
    expect(e.output("c", "out")).toBe(0);
  });
});

import { MUTE_KEY } from "../src";
describe("mute", () => {
  it("a muted node passes its first matching input through", () => {
    const reg = new Registry(); for (const n of nodes) reg.registerNodeType(n);
    const g: Graph = { schemaVersion: 2, plugins: [], assets: [], groups: [], nodes: [
      { id: "k", type: "test.const", pos: [0, 0], params: { value: 5 } },
      { id: "m", type: "test.add", pos: [0, 0], params: { [MUTE_KEY]: true } }], edges: [{ from: ["k", "out"], to: ["m", "a"] }] };
    const e = createEngine(g, reg, { dt: 1 / 60, seed: 1 }); e.tick();
    expect(e.output("m", "out")).toBe(5);
  });
});
