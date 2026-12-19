import { describe, expect, it } from "vitest";
import { createDemoRunner, DEMO_SCHEMA, type DemoHost, type DemoScenario } from "../src";

const bi = (t: string) => ({ en: t, ja: `ja ${t}` });
const scenario = (): DemoScenario => ({ schema: DEMO_SCHEMA, id: "t", title: bi("t"), chapters: [
  { id: "c1", title: bi("c1"), steps: [
    { id: "a", depth: 1, say: bi("A"), target: { testid: "x" } },
    { id: "b", depth: 2, say: bi("B"), do: { tool: "set", args: { v: 1 } }, expect: { tool: "get", path: "v", equals: 1 } },
    { id: "c", depth: 3, say: bi("C"), do: { tool: "set", args: { v: 2 } } } ] },
  { id: "c2", title: bi("c2"), steps: [{ id: "d", depth: 1, say: bi("D"), do: { ui: "click", testid: "go" }, hold: 500 }] } ] });
function fake(over: Partial<DemoHost> = {}) {
  const log: string[] = []; let v = 0;
  const host: DemoHost = {
    async callTool(id, args) { log.push(`tool ${id}${args.v !== undefined ? "=" + args.v : ""}`); if (id === "set") { v = Number(args.v); return { ok: true }; } return { ok: true, result: { v } }; },
    async ui(a) { log.push(`ui ${a.ui}`); }, highlight: (t) => { log.push(`hl ${t ? JSON.stringify(t) : "-"}`); }, caption: (t) => { if (t) log.push(`say ${t}`); },
    async wait(w) { log.push(`wait ${JSON.stringify(w)}`); }, async snapshot() { return v; }, async restore(t) { v = t as number; log.push(`restore ${t}`); }, ...over };
  return { host, log, get v() { return v; } };
}
describe("demo runner", () => {
  it("plays shown steps with captions and skips nothing it must apply (depth 2: C is silent)", async () => {
    const f = fake(); const r = createDemoRunner(scenario(), f.host, { depth: 2 }); const s = await r.runAll();
    expect(s.status).toBe("ended"); expect(f.log.filter((l) => l.startsWith("say"))).toEqual(["say A", "say B", "say D"]); expect(f.log).toContain("tool set=2"); expect(f.v).toBe(2);
    expect(f.log).toContain("wait {\"ms\":500}");
  });
  it("depth 3 shows every step; the language switches the caption", async () => {
    const f = fake(); const r = createDemoRunner(scenario(), f.host, { depth: 3, lang: "ja" }); await r.runAll(); expect(f.log.filter((l) => l.startsWith("say"))).toEqual(["say ja A", "say ja B", "say ja C", "say ja D"]);
  });
  it("a failed expect stops the run and reports why", async () => {
    const s = scenario(); (s.chapters[0].steps[1].expect as { equals: unknown }).equals = 99; const r = createDemoRunner(s, fake().host, { depth: 3 }); const st = await r.runAll();
    expect(st.status).toBe("failed"); expect(st.error).toMatch(/expected 99 but got 1/);
  });
  it("a failed tool stops the run", async () => {
    const r = createDemoRunner(scenario(), fake({ async callTool() { return { ok: false, reason: "nope" }; } }).host, { depth: 3 }); const st = await r.runAll(); expect(st.status).toBe("failed"); expect(st.error).toMatch(/nope/);
  });
  it("back restores the chapter checkpoint and replays silently up to the previous step", async () => {
    const f = fake(); const r = createDemoRunner(scenario(), f.host, { depth: 3 }); await r.runAll(); f.log.length = 0;
    await r.back(); expect(r.state.step).toBe(3); expect(r.state.status).toBe("paused"); expect(f.log[0]).toBe("restore 2"); expect(f.log.some((l) => l.startsWith("say"))).toBe(false); expect(f.v).toBe(2);
    const g = fake(); const q = createDemoRunner(scenario(), g.host, { depth: 3 }); await q.next(); await q.next(); await q.next(); expect(g.v).toBe(2); g.log.length = 0;
    await q.back(); expect(q.state.step).toBe(2); expect(g.log[0]).toBe("restore 0"); expect(g.log.filter((l) => l.startsWith("tool"))).toEqual(["tool set=1", "tool get"]); expect(g.v).toBe(1); // replayed a and b silently: the state before step c
  });
  it("pause stops between steps; play continues; stop resets", async () => {
    let release!: () => void; const gate = new Promise<void>((r) => { release = r; }); let first = true;
    const f = fake({ async wait() { if (first) { first = false; await gate; } } }); const r = createDemoRunner(scenario(), f.host, { depth: 3 }); r.play(); await new Promise((x) => setTimeout(x, 5)); r.pause(); release(); await new Promise((x) => setTimeout(x, 5));
    expect(r.state.status).toBe("paused"); const at = r.state.step; expect(at).toBeLessThan(4); r.stop(); expect(r.state.step).toBe(0); expect(r.state.status).toBe("idle");
  });
  it("changing the depth keeps the current step", async () => { const r = createDemoRunner(scenario(), fake().host, { depth: 1 }); await r.next(); await r.next(); r.setDepth(3); expect(r.state.shown).toBe(4); });
});
