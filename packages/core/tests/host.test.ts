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
    expect(ev.map((e) => e.type)).toEqual(["graphChanged", "mode"]); expect(h.api.getOutput("a", "o")).toBe(7);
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
    expect(ev.some((e) => e.type === "stopped")).toBe(true); // the editor halts its engine on this
  });
});
