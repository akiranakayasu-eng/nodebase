import { describe, it, expect } from "vitest";
import { createHistory, saveGraph, type Graph } from "../src";
const g = (): Graph => ({ schemaVersion: 1, plugins: [], groups: [], assets: [],
  nodes: [{ id: "a", type: "t", pos: [0, 0], params: { v: 1 } }, { id: "b", type: "t", pos: [1, 1], params: {} }],
  edges: [{ from: ["a", "out"], to: ["b", "in"] }] });
let T = 0; const now = () => T;
describe("history batch", () => {
  it("groups edits into one undo step and merges drag frames with a key", () => {
    const gr = g(); const s0 = saveGraph(gr); const h = createHistory(gr, { now });
    T = 0; h.batch("move", () => { h.moveNode("a", [1, 1]); h.moveNode("b", [2, 2]); });
    T = 100; h.batch("move", () => { h.moveNode("a", [5, 5]); h.moveNode("b", [6, 6]); });
    expect(gr.nodes[0].pos).toEqual([5, 5]); expect(gr.nodes[1].pos).toEqual([6, 6]);
    h.undo(); expect(saveGraph(gr)).toBe(s0); expect(h.canUndo).toBe(false);
    h.redo(); expect(gr.nodes[1].pos).toEqual([6, 6]);
    T = 5000; h.batch("del", () => { h.removeNode("a"); h.removeNode("b"); });
    expect(gr.nodes.length).toBe(0); h.undo(); expect(gr.nodes.length).toBe(2);
  });
});
describe("history", () => {
  it("undoes and redoes every command", () => {
    const gr = g(); const s0 = saveGraph(gr); const h = createHistory(gr, { now });
    T = 0; h.addNode({ id: "c", type: "t", pos: [2, 2], params: {} });
    T = 1000; h.connect({ from: ["b", "out"], to: ["c", "in"] });
    T = 2000; h.setParam("a", "v", 5);
    T = 3000; h.moveNode("a", [9, 9]);
    T = 4000; h.disconnect({ from: ["a", "out"], to: ["b", "in"] });
    const s1 = saveGraph(gr);
    while (h.canUndo) h.undo();
    expect(saveGraph(gr)).toBe(s0);
    while (h.canRedo) h.redo();
    expect(saveGraph(gr)).toBe(s1);
  });
  it("removeNode restores edges", () => {
    const gr = g(); const s0 = saveGraph(gr); const h = createHistory(gr, { now });
    h.removeNode("a");
    expect(gr.edges.length).toBe(0); expect(gr.nodes.length).toBe(1);
    h.undo(); expect(saveGraph(gr)).toBe(s0);
  });
  it("merges quick edits of the same target within 500ms", () => {
    const gr = g(); const h = createHistory(gr, { now });
    T = 0; h.setParam("a", "v", 2); T = 500; h.setParam("a", "v", 3);
    expect(h.size).toBe(1); h.undo(); expect(gr.nodes[0].params.v).toBe(1);
    T = 10000; h.setParam("a", "v", 4); T = 10501; h.setParam("a", "v", 5);
    expect(h.size).toBe(2);
  });
  it("drops redo on a new edit and caps at 200", () => {
    const gr = g(); const h = createHistory(gr, { now });
    h.connect({ from: ["a", "x"], to: ["b", "y"] }); h.undo(); expect(h.canRedo).toBe(true);
    h.connect({ from: ["a", "p"], to: ["b", "q"] }); expect(h.canRedo).toBe(false);
    for (let i = 0; i < 250; i++) h.connect({ from: ["a", `o${i}`], to: ["b", `i${i}`] });
    expect(h.size).toBe(200);
  });
});

import { describe as d2, it as i2, expect as e2 } from "vitest";
import { createHistory as ch2, expandGroups as eg2 } from "../src";
d2("groupNodes", () => {
  i2("folds a selection into a group, keeps boundary edges, and undoes", () => {
    const g: any = { schemaVersion: 1, plugins: [], assets: [], groups: [],
      nodes: [{ id: "a", type: "std.const", pos: [0, 0], params: {} }, { id: "b", type: "std.add", pos: [10, 0], params: {} }, { id: "c", type: "std.mul", pos: [20, 0], params: {} }],
      edges: [{ from: ["a", "out"], to: ["b", "a"] }, { from: ["b", "out"], to: ["c", "a"] }] };
    const h = ch2(g);
    e2(h.groupNodes(["b"], "G", "gi")).toBe("gi");
    e2(g.nodes.map((n: any) => n.id).sort()).toEqual(["a", "c", "gi"]);
    e2(g.edges.length).toBe(2);
    e2(eg2(g).nodes.some((n: any) => n.id === "gi/b")).toBe(true);
    h.undo();
    e2(g.nodes.length).toBe(3); e2(g.edges.length).toBe(2); e2(g.groups.length).toBe(0);
  });
});

import { describe as d3, it as i3, expect as e3 } from "vitest";
import { createHistory as ch3 } from "../src";
d3("onStep / dropOldest (one shared undo)", () => {
  i3("reports new steps only (merged drags report once) and can forget the oldest", () => {
    let t = 0; const seen: string[] = [];
    const g: any = { schemaVersion: 2, plugins: [], assets: [], groups: [], nodes: [{ id: "a", type: "t", pos: [0, 0], params: {} }], edges: [] };
    const h = ch3(g, { now: () => (t += 10), max: Infinity, onStep: (s) => seen.push(s.label + (s.key ? ":" + s.key : "")) });
    h.moveNode("a", [1, 0]); h.moveNode("a", [2, 0]); h.setParam("a", "k", 1);
    e3(seen).toEqual(["moveNode:m:a", "setParam:p:a:k"]); e3(h.size).toBe(2);
    h.dropOldest(); e3(h.size).toBe(1);
  });
});

import { describe as d4, it as i4, expect as e4 } from "vitest";
import { createHistory as ch4 } from "../src";
d4("ungroupNode", () => {
  i4("puts the inner nodes and lines back, applies instance overrides, undoes in one step", () => {
    const g: any = { schemaVersion: 1, plugins: [], assets: [], groups: [],
      nodes: [{ id: "a", type: "std.const", pos: [0, 0], params: {} }, { id: "b", type: "std.add", pos: [100, 0], params: { x: 1 } }, { id: "c", type: "std.mul", pos: [200, 0], params: {} }],
      edges: [{ from: ["a", "out"], to: ["b", "a"] }, { from: ["b", "out"], to: ["c", "a"] }] };
    const h = ch4(g);
    h.groupNodes(["b"], "G", "gi"); h.setParam("gi", "b.x", 7);
    const ids = h.ungroupNode("gi");
    e4(ids).toEqual(["b"]);
    e4(g.nodes.map((n: any) => n.id).sort()).toEqual(["a", "b", "c"]);
    e4(g.nodes.find((n: any) => n.id === "b").params.x).toBe(7);
    e4(g.edges.length).toBe(2); e4(g.groups.length).toBe(0);
    e4(g.edges.some((x: any) => x.from[0] === "a" && x.to[0] === "b" && x.to[1] === "a")).toBe(true);
    h.undo(); e4(g.nodes.some((n: any) => n.id === "gi")).toBe(true); e4(g.groups.length).toBe(1);
    e4(h.ungroupNode("a")).toBeUndefined();
  });
});
describe("history gesture and failures", () => {
  it("a drag is ONE undo step even when the pointer rests longer than the merge window", () => {
    const gr = g(); const s0 = saveGraph(gr); const h = createHistory(gr, { now });
    h.beginGesture();
    T = 0; h.moveNode("a", [1, 1]); T = 3000; h.moveNode("a", [2, 2]); T = 9000; h.moveNode("a", [3, 3]);
    h.endGesture();
    expect(gr.nodes[0].pos).toEqual([3, 3]); h.undo(); expect(saveGraph(gr)).toBe(s0); expect(h.canUndo).toBe(false);
  });
  it("two separate drags stay two steps, and a later move is not merged into a finished drag", () => {
    const gr = g(); const h = createHistory(gr, { now });
    T = 0; h.beginGesture(); h.moveNode("a", [1, 1]); h.endGesture();
    T = 10; h.beginGesture(); h.moveNode("a", [2, 2]); h.endGesture();
    T = 20; h.moveNode("a", [3, 3]);
    h.undo(); expect(gr.nodes[0].pos).toEqual([2, 2]); h.undo(); expect(gr.nodes[0].pos).toEqual([1, 1]); h.undo(); expect(gr.nodes[0].pos).toEqual([0, 0]);
  });
  it("edits applied before an exception inside batch can still be undone, and the error is re-thrown", () => {
    const gr = g(); const s0 = saveGraph(gr); const h = createHistory(gr, { now });
    T = 100000; expect(() => h.batch("x", () => { h.moveNode("a", [9, 9]); throw new Error("boom"); })).toThrow("boom");
    expect(gr.nodes[0].pos).toEqual([9, 9]); h.undo(); expect(saveGraph(gr)).toBe(s0);
    T = 200000; h.moveNode("b", [4, 4]); expect(h.canUndo).toBe(true);
  });
});

describe("history read-only", () => {
  it("refuses every edit, undo and redo while readOnly() is true, records nothing, and tells onRefused", () => {
    const gr = g(); let ro = false, refused = 0; const h = createHistory(gr, { now, readOnly: () => ro, onRefused: () => { refused++; } });
    h.setParam("a", "v", 2); expect(gr.nodes[0].params.v).toBe(2);
    ro = true; h.setParam("a", "v", 9); h.batch("move", () => { h.moveNode("a", [7, 7]); }); h.undo();
    expect(gr.nodes[0].params.v).toBe(2); expect(gr.nodes[0].pos).toEqual([0, 0]); expect(refused).toBeGreaterThanOrEqual(3);
    ro = false; h.undo(); expect(gr.nodes[0].params.v).toBe(1); // the one recorded step is still there; the refused ones left nothing
  });
  it("readOnlyAllow lets chosen parameter edits through while everything else stays refused", () => {
    const gr = g(); let refused = 0; const h = createHistory(gr, { now, readOnly: () => true, readOnlyAllow: (o) => o.key === "on", onRefused: () => { refused++; } });
    h.setParam("a", "on", true); expect(gr.nodes[0].params.on).toBe(true); expect(refused).toBe(0);
    h.setParam("a", "v", 9); h.moveNode("a", [3, 3]); h.undo();
    expect(gr.nodes[0].params.v).toBe(1); expect(gr.nodes[0].pos).toEqual([0, 0]); expect(gr.nodes[0].params.on).toBe(true); expect(refused).toBe(3);
  });
});

describe("linked parameters (ui 0.89.0)", () => {
  it("sets the linked parameters in the same undo step", () => {
    const gr = g(); gr.nodes[0].params = { x: 1, y: 2 };
    const h = createHistory(gr, { linked: (_n, key, v) => (key === "x" ? { y: (v as number) * 2 } : undefined) });
    h.setParam("a", "x", 5); expect(gr.nodes[0].params).toEqual({ x: 5, y: 10 });
    h.undo(); expect(gr.nodes[0].params).toEqual({ x: 1, y: 2 });
    h.redo(); expect(gr.nodes[0].params).toEqual({ x: 5, y: 10 });
  });
});
