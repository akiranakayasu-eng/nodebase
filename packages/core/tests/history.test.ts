import { describe, it, expect } from "vitest";
import { createHistory, saveGraph, type Graph } from "../src";
const g = (): Graph => ({ schemaVersion: 1, plugins: [], groups: [], assets: [],
  nodes: [{ id: "a", type: "t", pos: [0, 0], params: { v: 1 } }, { id: "b", type: "t", pos: [1, 1], params: {} }],
  edges: [{ from: ["a", "out"], to: ["b", "in"] }] });
let T = 0; const now = () => T;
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
