import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { loadGraph, saveGraph, SCHEMA_VERSION } from "../src";
const fx = (n: string) => readFileSync(new URL(`./fixtures/${n}`, import.meta.url), "utf8");
describe("format migration", () => {
  it("v1 sample file loads as the current version with app/plugins normalised", () => {
    const g = loadGraph(fx("graph-v1.json"));
    expect(g.schemaVersion).toBe(SCHEMA_VERSION); expect(g.app).toEqual({}); expect(g.plugins[0].version).toBe("1");
    expect(g.nodes[0].params.value).toBe(3);
  });
  it("v0 (no schemaVersion) sample file loads through the whole chain", () => {
    expect(loadGraph(fx("graph-v0.json")).schemaVersion).toBe(SCHEMA_VERSION);
  });
  it("saving then loading is stable, and a newer file is refused clearly", () => {
    const g = loadGraph(fx("graph-v1.json")); expect(saveGraph(loadGraph(saveGraph(g)))).toBe(saveGraph(g));
    expect(() => loadGraph(JSON.stringify({ schemaVersion: SCHEMA_VERSION + 1, nodes: [], edges: [] }))).toThrow(/newer/);
  });
});

describe("broken files are refused with a clear message", () => {
  const bad = (o: object) => () => loadGraph(JSON.stringify({ schemaVersion: SCHEMA_VERSION, nodes: [], edges: [], ...o }));
  it("plugins / groups / assets entries, app, self-loops and duplicate edges", () => {
    expect(bad({ plugins: [null] })).toThrow(/plugin #0/);
    expect(bad({ groups: [5, null] })).toThrow(/group #0/);
    expect(bad({ assets: [1] })).toThrow(/asset #0/);
    expect(bad({ app: [] })).toThrow(/app must be an object/);
    const n = [{ id: "a", type: "t", pos: [0, 0], params: {} }, { id: "b", type: "t", pos: [0, 0], params: {} }];
    expect(bad({ nodes: n, edges: [{ from: ["a", "o"], to: ["a", "i"] }] })).toThrow(/itself/);
    const e = { from: ["a", "o"], to: ["b", "i"] };
    expect(bad({ nodes: n, edges: [e, e] })).toThrow(/duplicate/);
  });
});
