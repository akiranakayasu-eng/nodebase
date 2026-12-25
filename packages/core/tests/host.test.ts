import { describe, it, expect } from "vitest";
import { createHost, type Graph, type HostEvent } from "../src";
const g: Graph = { schemaVersion: 1, plugins: [], groups: [], assets: [], nodes: [], edges: [] };
const st = (globalThis as unknown as { setTimeout(f: () => void, ms: number): unknown }).setTimeout;
const wait = (ms: number) => new Promise<void>((r) => st(() => r(), ms));
const mk = (jobs: any) => { const calls: any[] = []; const h = createHost(g, { setParam: (...a) => calls.push(a), output: () => 7 }, jobs); const ev: HostEvent[] = []; h.api.on((e) => ev.push(e)); return { h, calls, ev }; };
describe("host", () => {
  it("applies setParam and mode", () => {
    const { h, calls, ev } = mk({});
    h.send({ type: "setParam", node: "a", key: "k", value: 1 }); h.send({ type: "setMode", mode: "both" });
    expect(calls).toEqual([["a", "k", 1]]); expect(h.mode).toBe("both");
    expect(ev.map((e) => e.type)).toEqual(["graphChanged", "mode", "stop"]); expect(h.api.getOutput("a", "o")).toBe(7);
  });
  it("passes record:false on to the engine only when asked", () => {
    const { h, calls } = mk({}); h.send({ type: "setParam", node: "a", key: "k", value: 2, record: false }); expect(calls).toEqual([["a", "k", 2, { record: false }]]);
  });
  it("runs a job with progress and done", async () => {
    const { h, ev } = mk({ j: (_a: unknown, emit: any) => { emit(0.5, { x: 1 }); return { r: 1 }; } });
    h.send({ type: "runJob", job: "j" }); await wait(20);
    expect(ev).toEqual([{ type: "jobProgress", job: "j", progress: 0.5, metrics: { x: 1 } }, { type: "jobDone", job: "j", ok: true, result: { r: 1 } }]);
  });
  it("cancels an async job and reports unknown/failed jobs", async () => {
    const { h, ev } = mk({ j: async (_a: unknown, _e: any, cancelled: () => boolean) => { while (!cancelled()) await wait(2); return "stopped"; }, bad: () => { throw new Error("x"); } });
    h.send({ type: "runJob", job: "j" }); await wait(10); h.send({ type: "cancelJob", job: "j" }); await wait(20);
    h.send({ type: "runJob", job: "nope" }); h.send({ type: "runJob", job: "bad" }); await wait(20);
    expect(ev.filter((e) => e.type === "jobDone").map((e: any) => e.ok)).toEqual([true, false, false]);
  });
  it("stopAll cancels running jobs", async () => {
    const { h, ev } = mk({ j: async (_a: unknown, _e: any, c: () => boolean) => { while (!c()) await wait(2); return 1; } });
    h.send({ type: "runJob", job: "j" }); await wait(10); h.send({ type: "stopAll" }); await wait(20);
    expect(h.stopped).toBe(true); expect(ev.some((e) => e.type === "jobDone")).toBe(true);
  });
  it("stop events: stopAll, mode change and stopOutputs notify; tick goes only to tick listeners", () => {
    const { h, ev } = mk({}); const ticks: HostEvent[] = [];
    h.api.on((e) => ticks.push(e), { tick: true });
    h.send({ type: "setMode", mode: "both" }); h.send({ type: "setMode", mode: "both" });
    h.send({ type: "stopOutputs", reason: "output-off" } as any); h.send({ type: "stopAll" });
    h.emit({ type: "tick", time: 1 });
    const stops = ev.filter((e) => e.type === "stop").map((e: any) => e.reason);
    expect(stops).toEqual(["mode", "output-off", "stopAll"]);
    expect(ev.some((e) => e.type === "tick")).toBe(false);
    expect(ticks.some((e) => e.type === "tick")).toBe(true);
  });
});

describe("panel selection (ui 0.88.0)", () => {
  it("passes select / getSelection to the host's selection and is a no-op without one", () => {
    const g = { schemaVersion: 1, plugins: [], nodes: [], edges: [], groups: [], assets: [] } as never;
    const eng = { setParam() {}, output() { return undefined; } };
    let sel: string[] = []; const calls: unknown[] = [];
    const h = createHost(g, eng, {}, { select: (ids, o) => { sel = ids; calls.push(o); }, get: () => sel });
    h.api.select?.(["a", "b"], { reveal: true }); expect(h.api.getSelection?.()).toEqual(["a", "b"]); expect(calls[0]).toEqual({ reveal: true });
    const seen: unknown[] = []; h.api.on((e) => seen.push(e)); h.emit({ type: "selection", nodes: ["a"] }); expect(seen).toEqual([{ type: "selection", nodes: ["a"] }]);
    const bare = createHost(g, eng, {}); expect(() => bare.api.select?.(["x"])).not.toThrow(); expect(bare.api.getSelection?.()).toEqual([]);
  });
});
