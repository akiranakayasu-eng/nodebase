import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { loadProject, saveProject, loadGraph } from "../src";
const fx = (n: string) => readFileSync(new URL(`./fixtures/${n}`, import.meta.url), "utf8");
describe("project format v3", () => {
  it("a v2 file becomes graph 'main'; app moves to the project; v1 and v0 too", () => {
    const p = loadProject(fx("graph-v2.json"));
    expect(Object.keys(p.graphs)).toEqual(["main"]); expect(p.graphs.main.nodes[0].params.value).toBe(3);
    expect(p.app).toEqual({ lab: { layout: { version: 1 } } }); expect(p.docs).toEqual({});
    expect(Object.keys(loadProject(fx("graph-v1.json")).graphs)).toEqual(["main"]); expect(Object.keys(loadProject(fx("graph-v0.json")).graphs)).toEqual(["main"]);
  });
  it("round-trips several graphs, plugin documents and app settings untouched", () => {
    const p = loadProject(fx("graph-v2.json"));
    p.graphs.second = loadGraph(fx("graph-v1.json"));
    p.docs.scene = { type: "x.scene", data: { anything: [1, 2, { deep: true }] } };
    const back = loadProject(saveProject(p));
    expect(Object.keys(back.graphs).sort()).toEqual(["main", "second"]); expect(back.docs.scene).toEqual(p.docs.scene); expect(back.app).toEqual(p.app);
    expect(saveProject(loadProject(saveProject(back)))).toBe(saveProject(back));
  });
  it("a newer version and broken parts are refused with a clear message", () => {
    expect(() => loadProject(JSON.stringify({ schemaVersion: 4, graphs: {} }))).toThrow(/newer/);
    expect(() => loadProject(JSON.stringify({ schemaVersion: 3, graphs: { a: 5 } }))).toThrow(/graph "a"/);
    expect(() => loadProject(JSON.stringify({ schemaVersion: 3, graphs: {}, docs: { d: { data: 1 } } }))).toThrow(/doc "d"/);
    expect(() => loadProject(JSON.stringify({ schemaVersion: 3, graphs: { g: { nodes: [{ id: "a" }] } } }))).toThrow(/graph "g"/);
    expect(() => loadGraph(JSON.stringify({ schemaVersion: 3, nodes: [], edges: [] }))).toThrow(/newer/);
  });
});
