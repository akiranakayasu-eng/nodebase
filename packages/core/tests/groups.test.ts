import { describe, it, expect } from "vitest";
import { createEngine, expandGroups, expandGroupsEx, Registry, type Graph, type GroupDef, type NodeTypeDef } from "../src";

const num = [{ name: "out", type: "number" as const }];
const types: NodeTypeDef[] = [
  { type: "t.const", inputs: () => [], outputs: () => num, params: [{ name: "value", default: 0 }], evaluate: (c) => { c.outputs.out = c.params.value as number; } },
  { type: "t.add", inputs: () => [{ name: "a", type: "number", default: 0 }, { name: "b", type: "number", default: 0 }], outputs: () => num, params: [], evaluate: (c) => { c.outputs.out = (c.inputs.a as number) + (c.inputs.b as number); } },
];
const reg = () => { const r = new Registry(); types.forEach((t) => r.registerNodeType(t)); return r; };
// group "plus5": out = in + 5
const plus5: GroupDef = { id: "plus5",
  nodes: [{ id: "k", type: "t.const", pos: [0, 0], params: { value: 5 } }, { id: "s", type: "t.add", pos: [1, 0], params: {} }],
  edges: [{ from: ["k", "out"], to: ["s", "b"] }],
  inputs: [{ name: "in", node: "s", port: "a" }], outputs: [{ name: "out", node: "s", port: "out" }] };
const N = (id: string, type: string, params: Record<string, unknown> = {}) => ({ id, type, pos: [0, 0] as [number, number], params });
const g = (nodes: Graph["nodes"], edges: Graph["edges"], groups: unknown[] = [plus5]): Graph => ({ schemaVersion: 1, plugins: [], assets: [], groups, nodes, edges });

describe("groups", () => {
  it("expands an instance and rewires ports", () => {
    const x = expandGroups(g([N("c", "t.const", { value: 1 }), N("p", "group:plus5")], [{ from: ["c", "out"], to: ["p", "in"] }]));
    expect(x.nodes.map((n) => n.id).sort()).toEqual(["c", "p/k", "p/s"]);
    const e = createEngine(x, reg(), { dt: 1, seed: 1 }); e.tick();
    expect(e.output("p/s", "out")).toBe(6);
  });
  it("duplicates with per-instance parameter overrides", () => {
    const x = expandGroups(g([N("c", "t.const", { value: 1 }), N("p1", "group:plus5"), N("p2", "group:plus5", { "k.value": 10 })],
      [{ from: ["c", "out"], to: ["p1", "in"] }, { from: ["c", "out"], to: ["p2", "in"] }]));
    const e = createEngine(x, reg(), { dt: 1, seed: 1 }); e.tick();
    expect(e.output("p1/s", "out")).toBe(6); expect(e.output("p2/s", "out")).toBe(11);
  });
  it("downstream edges from a group output", () => {
    const x = expandGroups(g([N("c", "t.const", { value: 1 }), N("p", "group:plus5"), N("z", "t.add")], [{ from: ["c", "out"], to: ["p", "in"] }, { from: ["p", "out"], to: ["z", "a"] }]));
    const e = createEngine(x, reg(), { dt: 1, seed: 1 }); e.tick();
    expect(e.output("z", "out")).toBe(6);
  });
  it("nests groups and rejects cycles; unknown groups stay as missing", () => {
    const outer: GroupDef = { id: "outer", nodes: [{ id: "i", type: "group:plus5", pos: [0, 0], params: {} }], edges: [], inputs: [{ name: "in", node: "i", port: "in" }], outputs: [{ name: "out", node: "i", port: "out" }] };
    const x = expandGroups(g([N("c", "t.const", { value: 1 }), N("o", "group:outer")], [{ from: ["c", "out"], to: ["o", "in"] }], [plus5, outer]));
    const e = createEngine(x, reg(), { dt: 1, seed: 1 }); e.tick();
    expect(e.output("o/i/s", "out")).toBe(6);
    const loop: GroupDef = { id: "loop", nodes: [{ id: "a", type: "group:loop", pos: [0, 0], params: {} }], edges: [], inputs: [], outputs: [] };
    expect(() => expandGroups(g([N("l", "group:loop")], [], [loop]))).toThrow(/cycle/);
    expect(expandGroups(g([N("u", "group:nope")], [], [])).nodes[0].missing).toBe(true);
  });
  it("reports where a group's named outputs live", () => {
    const { outputs, graph } = expandGroupsEx(g([N("c", "t.const", { value: 1 }), N("p", "group:plus5")], [{ from: ["c", "out"], to: ["p", "in"] }]));
    expect(outputs.get("p")).toEqual({ out: ["p/s", "out"] });
    const e = createEngine(graph, reg(), { dt: 1, seed: 1 }); e.tick();
    const [id, port] = outputs.get("p")!.out; expect(e.output(id, port)).toBe(6);
  });
});
