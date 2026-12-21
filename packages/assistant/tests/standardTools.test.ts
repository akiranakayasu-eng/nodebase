import { describe, it, expect } from "vitest";
import { createToolRegistry, registerStandardTools, registerDescribeTool, scrub, withDailyLimit, DailyLimitError, validateArgs, type AssistantTransport } from "../src";
import { createHistory, type Graph } from "../../core/src";

const mk = () => { const g: Graph = { schemaVersion: 1, plugins: [], nodes: [{ id: "a", type: "t", pos: [0, 0], params: { gain: 1, apiKey: "sk-secret", wifiPassword: "pw" } }, { id: "b", type: "t", pos: [0, 0], params: {} }], edges: [], groups: [], assets: [] }; const h = createHistory(g);
  const reg = createToolRegistry(); registerStandardTools(reg, { graph: () => g, history: () => h, hasNodeType: (t) => t === "t" }); const run = async (id: string, args: Record<string, unknown> = {}) => { const t = reg.list().find((x) => x.id === id)!; expect(validateArgs(t.schema, args)).toEqual([]); return t.run(args, { dryRun: true }); }; return { g, h, reg, run }; };

describe("standard tools", () => {
  it("lists the graph with secret-looking values hidden", async () => {
    const { run } = mk(); const r = await run("graph.list"); expect(r.ok).toBe(true); const s = JSON.stringify((r as { result: unknown }).result); expect(s).not.toContain("sk-secret"); expect(s).not.toContain("pw\""); expect(s).toContain("(hidden)"); expect(s).toContain("gain");
  });
  it("sets a value through the history (one undo) and refuses secret names", async () => {
    const { g, h, run } = mk(); expect((await run("graph.setParam", { id: "a", key: "gain", value: 5 })).ok).toBe(true); expect(g.nodes[0].params.gain).toBe(5); h.undo(); expect(g.nodes[0].params.gain).toBe(1);
    expect((await run("graph.setParam", { id: "a", key: "apiKey", value: "x" })).ok).toBe(false); expect(g.nodes[0].params.apiKey).toBe("sk-secret");
    expect((await run("graph.setParam", { id: "zz", key: "gain", value: 1 })).ok).toBe(false);
  });
  it("adds only known node types, connects, disconnects and removes (all undoable)", async () => {
    const { g, h, run } = mk(); expect((await run("graph.addNode", { type: "nope" })).ok).toBe(false); const r = await run("graph.addNode", { type: "t" }); expect(r.ok).toBe(true); expect(g.nodes.length).toBe(3);
    expect((await run("graph.connect", { from: "a", out: "o", to: "b", in: "i" })).ok).toBe(true); expect(g.edges.length).toBe(1); expect((await run("graph.connect", { from: "a", out: "o", to: "a", in: "i" })).ok).toBe(false);
    expect((await run("graph.disconnect", { from: "a", out: "o", to: "b", in: "i" })).ok).toBe(true); expect(g.edges.length).toBe(0); expect((await run("graph.remove", { id: "b" })).ok).toBe(true); h.undo(); expect(g.nodes.some((n) => n.id === "b")).toBe(true);
  });
  it("describe is scrubbed and cut", async () => {
    const reg = createToolRegistry(); registerDescribeTool(reg, () => ({ mode: "live", token: "abc", big: "x".repeat(20000) })); const r = await reg.list()[0].run({}, { dryRun: true }); const s = JSON.stringify((r as { result: unknown }).result); expect(s).not.toContain("abc"); expect(s.length).toBeLessThan(9000);
    expect(JSON.stringify(scrub({ a: [1, 2], ssid: "home" }))).toContain("(hidden)");
  });
});
describe("daily limit", () => {
  it("counts tokens and refuses after the limit; a new day resets", async () => {
    let store: { day: string; tokens: number } | null = null; let day = "d1"; const inner: AssistantTransport = { async send() { return { content: [{ type: "text", text: "x" }], stop_reason: "end_turn", usage: { input_tokens: 60, output_tokens: 40 } }; } };
    const t = withDailyLimit(inner, { maxTokens: 150, store: { get: () => store, set: (v) => { store = v; } }, today: () => day }); const req = { system: "", messages: [], tools: [] };
    await t.send(req); expect(t.used()).toBe(100); await t.send(req); expect(t.used()).toBe(200); await expect(t.send(req)).rejects.toBeInstanceOf(DailyLimitError); day = "d2"; expect(t.used()).toBe(0); await t.send(req);
  });
});
