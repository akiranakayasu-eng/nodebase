import { describe, it, expect } from "vitest";
import { createEngine, createHistory, loadGraph, saveGraph, expandGroups, Registry, type Graph, type NodeTypeDef } from "../src";

// 境界条件の試験（チェック役）/ Boundary-condition tests written by the checker role.
const num = [{ name: "out", type: "number" as const }];
const defs: NodeTypeDef[] = [
  { type: "t.const", inputs: () => [], outputs: () => num, params: [{ name: "value", default: 0 }], evaluate: (c) => { c.outputs.out = c.params.value as number; } },
  { type: "t.add", inputs: () => [{ name: "a", type: "number", default: 10 }, { name: "b", type: "number", default: 20 }], outputs: () => num, params: [], evaluate: (c) => { c.outputs.out = (c.inputs.a as number) + (c.inputs.b as number); } },
  { type: "t.boom", inputs: () => [], outputs: () => num, params: [], evaluate: () => { throw new Error("boom"); } },
  { type: "t.count", timeDependent: true, inputs: () => [], outputs: () => num, params: [], evaluate: (c) => { const s = c.state as { n?: number }; s.n = (s.n ?? 0) + 1; c.outputs.out = s.n; } },
];
const reg = () => { const r = new Registry(); defs.forEach((d) => r.registerNodeType(d)); return r; };
const G = (nodes: Graph["nodes"], edges: Graph["edges"] = []): Graph => ({ schemaVersion: 1, plugins: [], groups: [], assets: [], nodes, edges });
const N = (id: string, type = "t.const", params: Record<string, unknown> = {}) => ({ id, type, pos: [0, 0] as [number, number], params });

describe("loadGraph rejects broken files with a clear error (opening a bad file must not crash the editor)", () => {
  for (const [name, text] of [["null", "null"], ["array", "[]"], ["number", "5"], ["string", '"x"'], ["not json", "not json"], ["nodes not array", '{"nodes":3}'],
    ["node without id", '{"nodes":[{"type":"t.const"}]}'], ["duplicate ids", '{"nodes":[{"id":"a","type":"t.const"},{"id":"a","type":"t.const"}]}'],
    ["dangling edge", '{"nodes":[{"id":"a","type":"t.const"}],"edges":[{"from":["a","out"],"to":["zzz","in"]}]}'],
    ["newer schema", '{"schemaVersion":99}']] as const)
    it(name, () => { expect(() => loadGraph(text)).toThrow(); });
  it("fills in missing pos/params so save works", () => {
    const g = loadGraph('{"nodes":[{"id":"a","type":"t.const"}]}');
    expect(g.nodes[0].pos).toEqual([0, 0]); expect(g.nodes[0].params).toEqual({});
    expect(() => saveGraph(g)).not.toThrow();
  });
  it("keeps unknown node types and extra fields through save/load", () => {
    const g = loadGraph(saveGraph(G([N("a", "ghost.x", { k: 1 })])));
    expect(g.nodes[0].type).toBe("ghost.x"); expect(g.nodes[0].params).toEqual({ k: 1 });
  });
});

describe("engine boundaries", () => {
  it("empty graph", () => { const e = createEngine(G([]), reg(), { dt: 1, seed: 1 }); e.runSteps(3); expect(e.time).toBe(3); });
  it("a dangling edge is reported as such, not as a cycle", () => {
    expect(() => createEngine(G([N("a")], [{ from: ["a", "out"], to: ["zzz", "a"] }]), reg(), { dt: 1, seed: 1 })).toThrow(/unknown node/);
  });
  it("a real cycle is reported", () => {
    expect(() => createEngine(G([N("a", "t.add"), N("b", "t.add")], [{ from: ["a", "out"], to: ["b", "a"] }, { from: ["b", "out"], to: ["a", "a"] }]), reg(), { dt: 1, seed: 1 })).toThrow(/cycle/);
  });
  it("an input whose source failed keeps the port default instead of undefined", () => {
    const e = createEngine(G([N("x", "t.boom"), N("s", "t.add")], [{ from: ["x", "out"], to: ["s", "a"] }]), reg(), { dt: 1, seed: 1 });
    e.runSteps(2); expect(e.output("s", "out")).toBe(30); expect(e.errors().get("x")).toBe("boom");
  });
  it("a missing-plugin source leaves the downstream default", () => {
    const e = createEngine(G([N("g", "ghost.x"), N("s", "t.add")], [{ from: ["g", "out"], to: ["s", "b"] }]), reg(), { dt: 1, seed: 1 });
    e.runSteps(2); expect(e.output("s", "out")).toBe(30);
  });
  it("touch() re-evaluates after an in-place parameter edit and keeps state and time", () => {
    const g = G([N("c", "t.const", { value: 1 }), N("k", "t.count")]); const e = createEngine(g, reg(), { dt: 1, seed: 1 });
    e.runSteps(5); expect(e.output("k", "out")).toBe(5);
    g.nodes[0].params.value = 7; e.touch("c"); e.tick();
    expect(e.output("c", "out")).toBe(7); expect(e.output("k", "out")).toBe(6); expect(e.time).toBe(6);
  });
  it("10,000 chained nodes build quickly (topological sort is linear)", () => {
    const nodes = Array.from({ length: 10000 }, (_, i) => N(`n${i}`, "t.add")); const edges = nodes.slice(1).map((n, i) => ({ from: [`n${i}`, "out"] as [string, string], to: [n.id, "a"] as [string, string] }));
    const t0 = performance.now(); createEngine(G(nodes, edges), reg(), { dt: 1, seed: 1 }); expect(performance.now() - t0).toBeLessThan(1500);
  });
  it("group expansion with an unknown group keeps the node as missing and does not throw", () => {
    const g = expandGroups(G([N("w", "group:nope")])); expect(g.nodes[0].missing).toBe(true);
  });
});

describe("history.connect rules", () => {
  const base = () => G([N("a"), N("b", "t.add"), N("c", "t.add")]);
  it("rejects a duplicate and a self loop", () => {
    const g = base(), h = createHistory(g);
    expect(h.connect({ from: ["a", "out"], to: ["b", "a"] })).toBe(true);
    expect(h.connect({ from: ["a", "out"], to: ["b", "a"] })).toBe(false);
    expect(h.connect({ from: ["b", "out"], to: ["b", "b"] })).toBe(false);
    expect(g.edges.length).toBe(1);
  });
  it("rejects a connection that would make a cycle", () => {
    const g = base(), h = createHistory(g);
    h.connect({ from: ["b", "out"], to: ["c", "a"] });
    expect(h.connect({ from: ["c", "out"], to: ["b", "a"] })).toBe(false);
    expect(g.edges.length).toBe(1); expect(() => createEngine(g, reg(), { dt: 1, seed: 1 })).not.toThrow();
  });
  it("an input takes one source: the new edge replaces the old one, and undo brings the old one back", () => {
    const g = base(), h = createHistory(g);
    h.connect({ from: ["a", "out"], to: ["b", "a"] });
    expect(h.connect({ from: ["c", "out"], to: ["b", "a"] })).toBe(true);
    expect(g.edges.map((e) => e.from[0])).toEqual(["c"]);
    h.undo(); expect(g.edges.map((e) => e.from[0])).toEqual(["a"]);
    h.redo(); expect(g.edges.map((e) => e.from[0])).toEqual(["c"]);
  });
  it("remove then undo restores node and its edges; redo removes again", () => {
    const g = base(), h = createHistory(g); h.connect({ from: ["a", "out"], to: ["b", "a"] });
    h.removeNode("b"); expect(g.nodes.length).toBe(2); expect(g.edges.length).toBe(0);
    h.undo(); expect(g.nodes.length).toBe(3); expect(g.edges.length).toBe(1);
    h.redo(); expect(g.nodes.length).toBe(2); expect(g.edges.length).toBe(0);
  });
});

import { loadGraph as lg3, saveGraph as sg3 } from "../src";
describe("app field", () => {
  it("round-trips app settings it does not understand", () => {
    const g = lg3(JSON.stringify({ schemaVersion: 1, nodes: [], edges: [], app: { foo: { x: [1, 2], v: 3 }, bar: "z" } }));
    const g2 = lg3(sg3(g));
    expect(g2.app).toEqual({ foo: { x: [1, 2], v: 3 }, bar: "z" });
  });
});

import { sampleTrack as st4 } from "../src";
describe("tracks", () => {
  it("interpolates, holds, and drives a param over virtual time", () => {
    expect(st4([[0, 0], [2, 10]], 1)).toBe(5); expect(st4([[1, 3]], 0)).toBe(3); expect(st4([[1, 3], [2, 4]], 9)).toBe(4); expect(st4([], 1)).toBeUndefined();
    const reg = new Registry();
    reg.registerNodeType({ type: "t.id", inputs: () => [], outputs: () => [{ name: "out", type: "number" } as never], params: [{ name: "v", type: "number", default: 0 } as never], evaluate: (c: any) => { c.outputs.out = c.params.v; } } as NodeTypeDef);
    const g = lg3(JSON.stringify({ schemaVersion: 1, nodes: [{ id: "a", type: "t.id", pos: [0, 0], params: {}, tracks: { v: [[1, 0], [0, 10]] } }], edges: [] }));
    expect(g.nodes[0].tracks!.v[0][0]).toBe(0); // sorted on load
    const e = createEngine(g, reg, { dt: 0.5, seed: 1 });
    e.runSteps(1); expect(e.output("a", "out")).toBe(10);
    e.runSteps(1); expect(e.output("a", "out")).toBe(5);
    const h = createHistory(g); h.setKey("a", "v", [2, 1]); expect(g.nodes[0].tracks!.v.length).toBe(3); h.undo(); expect(g.nodes[0].tracks!.v.length).toBe(2);
    h.removeKey("a", "v", 0); expect(g.nodes[0].tracks!.v.length).toBe(1); h.undo(); expect(g.nodes[0].tracks!.v.length).toBe(2);
  });
});
