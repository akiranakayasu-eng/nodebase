import { describe, it, expect } from "vitest";
import type { EngineMessage, HostEvent, PanelApi } from "../../core/src";
import { BenchController, defaultBenchIds, type BenchView } from "../src";

const fake = (out: Record<string, Float32Array | undefined> = {}) => {
  const sent: EngineMessage[] = [];
  const api: PanelApi = { getGraph: () => { throw new Error("unused"); }, getOutput: (_n, p) => out[p], send: (m) => { sent.push(m); }, on: (_f: (e: HostEvent) => void) => () => {} };
  const vals: Record<string, number> = {}; let status = ""; const cb: { change?: (k: "a" | "b" | "c" | "d" | "led", v: number) => void; pulse?: () => void; stop?: () => void } = {};
  const view: BenchView = { setValue: (k, v) => { vals[k] = v; }, setStatus: (t) => { status = t; }, onChange: (f) => { cb.change = f; }, onPulse: (f) => { cb.pulse = f; }, onStop: (f) => { cb.stop = f; } };
  return { api, sent, vals, view, cb, status: () => status };
};

describe("BenchController", () => {
  it("slider -> setParam on the bench const node, clamped to 0..1", () => {
    const f = fake(); new BenchController(f.api, f.view);
    f.cb.change!("b", 1.7);
    expect(f.sent.filter((m) => m.type === "setParam" && m.node === defaultBenchIds.b)).toEqual([{ type: "setParam", node: defaultBenchIds.b, key: "value", value: 1 }]);
    expect(f.vals.b).toBe(1);
  });
  it("only one wire is on at a time (the firmware drives one)", () => {
    const f = fake(); new BenchController(f.api, f.view);
    f.cb.change!("a", 1); f.cb.change!("c", 0.5);
    expect(f.vals.a).toBe(0); expect(f.vals.c).toBe(0.5);
  });
  it("pulse bends A, then releases after 3 s", () => {
    const f = fake(); const q: { ms: number; fn: () => void }[] = [];
    new BenchController(f.api, f.view, defaultBenchIds, (ms, fn) => { q.push({ ms, fn }); });
    f.cb.pulse!();
    expect(q[0].ms).toBe(3000); expect(f.vals.a).toBe(1);
    q[0].fn(); expect(f.vals.a).toBe(0);
  });
  it("stop zeroes the wires and sends stopAll", () => {
    const f = fake(); new BenchController(f.api, f.view);
    f.cb.stop!();
    expect(f.sent.filter((m) => m.type === "setParam").length).toBe(4);
    expect(f.sent[f.sent.length - 1]).toEqual({ type: "stopAll" });
  });
  it("refresh shows the sma state and the protection lock", () => {
    const f = fake({ x: Float32Array.of(0.5), ue: Float32Array.of(0), locked: Float32Array.of(1) });
    const c = new BenchController(f.api, f.view); c.refresh();
    expect(f.status()).toBe("x=0.50 drive=0.00 強制オフ中 / locked");
    const g = fake(); new BenchController(g.api, g.view).refresh(); expect(g.status()).toBe("—");
  });
});
