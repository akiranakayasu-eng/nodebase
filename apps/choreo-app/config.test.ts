import { describe, it, expect } from "vitest";
import { Registry, createEngine, type Graph } from "../../packages/core/src";
import { plugins, extend } from "./config";

describe("choreo-app start graph", () => {
  it("loads every plugin and the start graph evaluates (no body connected = zeros)", () => {
    const registry = new Registry(); for (const p of plugins) registry.use(p);
    const graph: Graph = { schemaVersion: 2, plugins: [], nodes: [], edges: [], groups: [], assets: [] }; extend(graph);
    const engine = createEngine(graph, registry, { dt: 1 / 44, seed: 1 }); engine.tick();
    expect(graph.nodes.map((n) => n.type)).toEqual(["sense.body.presence", "link.smooth"]);
  });
});
