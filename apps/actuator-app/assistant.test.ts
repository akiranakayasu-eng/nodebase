import { describe, it, expect } from "vitest";
import { assistant } from "./config";
const call = (t: unknown, args: Record<string, unknown>) => (t as { run(a: Record<string, unknown>, c: { dryRun: boolean }): unknown }).run(args, { dryRun: true });
const mk = () => {
  const sets: [string, string, unknown][] = [];
  const nodes = ["bench.a", "bench.b", "bench.c", "bench.d"].map((id) => ({ id, type: "std.const", params: { value: 0 } })).concat([{ id: "swarm", type: "actuator.swarm", params: { count: 1500 } as never }, { id: "show.dmx", type: "actuator.dmx", params: { estop: 0 } as never }] as never);
  const a = assistant({ graph: () => ({ nodes, edges: [], groups: [], plugins: [], assets: [], schemaVersion: 1 }) as never, history: () => ({ setParam: (id: string, k: string, v: unknown) => { sets.push([id, k, v]); } }) as never, registry: {} as never });
  return { a, sets };
};
describe("nagi LLM panel tools", () => {
  it("has no tool that arms output, releases E-STOP or switches Dry run; Dry run stays on", () => {
    const { a } = mk(); const ids = a.tools.map((t) => t.id);
    expect(ids.some((i) => /arm|release|dryrun/i.test(i))).toBe(false); expect(a.getDryRun()).toBe(true);
  });
  it("drives one Bench wire and zeroes the others", () => {
    const { a, sets } = mk(); const t = a.tools.find((x) => x.id === "nagi.bench.setWire")!;
    expect(call(t, { wire: "W", level: 0.5 })).toEqual({ ok: true, result: "W=0.5" });
    expect(sets.filter((s) => s[2] !== 0).map((s) => s[0])).toEqual(["bench.c"]); expect(sets.length).toBe(4);
    expect((call(t, { wire: "X", level: 1 }) as { ok: boolean }).ok).toBe(false);
  });
  it("E-STOP only engages (1), and describe has no secrets", () => {
    const { a, sets } = mk(); call(a.tools.find((x) => x.id === "nagi.output.estop")!, {});
    expect(sets).toEqual([["show.dmx", "estop", 1]]); expect(JSON.stringify(a.describe())).not.toMatch(/key|token|password|ssid/i);
  });
});
