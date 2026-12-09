import { describe, it, expect } from "vitest";
import { createWorkerRunner, serveJobs, type WorkerLike } from "../src";
const st = (globalThis as unknown as { setTimeout(f: () => void, ms: number): unknown }).setTimeout;
const wait = (ms: number) => new Promise<void>((r) => st(() => r(), ms));

/** In-process fake: parent and child ports wired together. */
function fake(jobs: Parameters<typeof serveJobs>[0]) {
  const state = { terminated: 0 };
  const child = { onmessage: null as any, postMessage: (m: unknown) => { st(() => parent.onmessage?.({ data: m }), 0); } };
  const parent: WorkerLike = { onmessage: null, postMessage: (m) => { st(() => child.onmessage?.({ data: m }), 0); }, terminate: () => { state.terminated++; } };
  serveJobs(jobs, child);
  return { parent, state };
}
describe("worker runner", () => {
  it("streams progress and resolves", async () => {
    const f = fake({ j: (_a, emit) => { emit(0.25); emit(1, { k: 2 }); return { ok: 1 }; } });
    const seen: number[] = [];
    const r = await createWorkerRunner(() => f.parent)("j")(null, (p) => seen.push(p), () => false);
    expect(r).toEqual({ ok: 1 }); expect(seen).toEqual([0.25, 1]); expect(f.state.terminated).toBe(1);
  });
  it("rejects on error and unknown job", async () => {
    const f = fake({ bad: () => { throw new Error("boom"); } });
    await expect(createWorkerRunner(() => f.parent)("bad")(null, () => {}, () => false)).rejects.toBeDefined();
    const g = fake({});
    await expect(createWorkerRunner(() => g.parent)("nope")(null, () => {}, () => false)).rejects.toBeDefined();
  });
  it("terminates on cancel", async () => {
    const f = fake({ slow: async () => { await wait(500); return 1; } });
    let c = false; const p = createWorkerRunner(() => f.parent, { pollMs: 5 })("slow")(null, () => {}, () => c);
    await wait(20); c = true;
    expect(await p).toEqual({ cancelled: true }); expect(f.state.terminated).toBe(1);
  });
});
