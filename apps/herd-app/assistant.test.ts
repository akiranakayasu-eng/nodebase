import { describe, it, expect } from "vitest";
import type { Graph } from "../../packages/core/src";
import { herdTools, assistantRefs } from "./assistant";
const tool = (id: string) => herdTools.find((t) => t.id === id)!;
describe("Herd Studio assistant tools", () => {
  it("has no equipment tool (this app has no hardware) and every tool is bilingual", () => {
    for (const t of herdTools) { expect(t.risk).not.toBe("device"); expect(t.ja && t.en && t.description).toBeTruthy(); }
  });
  it("herd.provenance never reports an unsourced value as sourced", async () => {
    const r = await tool("herd.provenance").run({}, {} as never); expect(r.ok).toBe(true);
    const rows = (r as { result: { name: string; status: string; label: string }[] }).result;
    expect(rows.some((x) => x.status === "unsourced" && x.label.includes("出典なし"))).toBe(true);
    for (const x of rows) if (x.status !== "single-source") expect(x.label).not.toContain("single source");
  });
  it("herd.setViewer clamps to the unit world and edits only the viewer nodes", async () => {
    assistantRefs.graph = { nodes: [{ id: "herd.vx", type: "std.const", pos: [0, 0], params: { value: 0.5 } }, { id: "herd.vy", type: "std.const", pos: [0, 0], params: { value: 0.5 } }], edges: [], groups: [] } as unknown as Graph;
    const r = await tool("herd.setViewer").run({ x: 3, y: -1 }, {} as never); expect(r.ok).toBe(true);
    expect(assistantRefs.graph.nodes.map((n) => n.params.value)).toEqual([1, 0]);
    assistantRefs.graph = { nodes: [], edges: [], groups: [] } as unknown as Graph; expect((await tool("herd.setViewer").run({ x: 0, y: 0 }, {} as never)).ok).toBe(false);
  });
});
