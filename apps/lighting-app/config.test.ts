import { describe, it, expect } from "vitest";
import { Registry, createEngine, type Graph } from "../../packages/core/src";
import { plugins, extend } from "./config";

describe("lighting-app demo graph", () => {
  it("runs: sliders -> RGB fixture -> universe 1 slots", () => {
    const registry = new Registry();
    for (const p of plugins) registry.use(p);
    const graph: Graph = { schemaVersion: 2, plugins: [], nodes: [], edges: [], groups: [], assets: [] };
    extend(graph);
    const engine = createEngine(graph, registry, { dt: 1 / 44, seed: 1 });
    engine.tick();
    const u = engine.output("lx.universe", "slots") as Uint8Array;
    expect([u[0], u[1], u[2], u[3]]).toEqual([255, 255, 102, 26]);
  });
});
