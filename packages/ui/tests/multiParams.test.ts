import { describe, it, expect } from "vitest";
import { Registry, createHistory, type Graph } from "../../core/src";
import { sharedParams, singleOnlyParams, setShared, setOnSelection } from "../src/multiParams";

const mk = () => {
  const reg = new Registry();
  reg.registerNodeType({ type: "ring", params: [{ name: "ring_mcp", default: 10, shared: "mcp" }, { name: "ring_pip", default: 5 }, { name: "curl", default: 0 }, { name: "mcp", default: 99 }], inputs: [], outputs: [], evaluate() {} } as never);
  reg.registerNodeType({ type: "little", params: [{ name: "little_mcp", default: 20, shared: "mcp" }, { name: "little_pip", default: 7 }, { name: "curl", default: 0 }, { name: "on", default: true }], inputs: [], outputs: [], evaluate() {} } as never);
  const g: Graph = { schemaVersion: 1, plugins: [], nodes: [{ id: "a", type: "ring", pos: [1, 2], params: { ring_mcp: 11 } }, { id: "b", type: "little", pos: [3, 4], params: { little_mcp: 33, curl: 2 } }], edges: [], groups: [], assets: [] };
  return { reg, g, h: createHistory(g) };
};
describe("multi-select shared params", () => {
  it("groups only declared keys and equal names; different names stay single-only", () => {
    const { reg, g } = mk(); const rows = sharedParams(g.nodes as never, reg);
    expect(rows.map((r) => r.key).sort()).toEqual(["curl", "mcp"]);
    const mcp = rows.find((r) => r.key === "mcp")!;
    expect(mcp.has.map((h) => h.name)).toEqual(["ring_mcp", "little_mcp"]); // known edge: ring's own undeclared param literally named "mcp" collides with the declared key "mcp" and is hidden behind it (plugins must not reuse a declared key as a plain name)
    expect(mcp.mixed).toBe(true);
    expect(singleOnlyParams(g.nodes as never, reg).map((r) => r.has[0].name).sort()).toEqual(["little_pip", "on", "ring_pip"]);
  });
  it("one edit sets all, and one undo restores every original value", () => {
    const { reg, g, h } = mk(); const sel = new Set(["a", "b"]);
    setShared(h, reg, g.nodes as never, sel, "mcp", 50);
    expect([g.nodes[0].params.ring_mcp, g.nodes[1].params.little_mcp]).toEqual([50, 50]);
    expect(g.nodes[0].params.mcp).toBeUndefined();
    h.undo();
    expect([g.nodes[0].params.ring_mcp, g.nodes[1].params.little_mcp]).toEqual([11, 33]); // 1 undo = both back to their own values
    h.redo(); expect(g.nodes[1].params.little_mcp).toBe(50);
  });
  it("a control on a node body follows the selection; unselected nodes and positions stay", () => {
    const { reg, g, h } = mk();
    setOnSelection(h, reg, g.nodes as never, new Set(["a", "b"]), "a", "ring_mcp", 7);
    expect(g.nodes[1].params.little_mcp).toBe(7);
    setOnSelection(h, reg, g.nodes as never, new Set(["a"]), "a", "ring_mcp", 8); // alone: only itself
    expect(g.nodes[1].params.little_mcp).toBe(7);
    expect(g.nodes.map((n) => n.pos)).toEqual([[1, 2], [3, 4]]);
  });
});
