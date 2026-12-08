import { describe, it, expect } from "vitest";
import type { EngineMessage, HostEvent, PanelApi } from "../../core/src";
import { actuatorJobs, runTrainJob, TrainPanelController, type TrainView } from "../src";

const fakeApi = () => {
  const sent: EngineMessage[] = []; let l: ((e: HostEvent) => void) | null = null;
  const api: PanelApi = { getGraph: () => { throw new Error("unused"); }, getOutput: () => undefined, send: (m) => { sent.push(m); }, on: (f) => { l = f; return () => { l = null; }; } };
  return { api, sent, emit: (e: HostEvent) => l?.(e), hasListener: () => l !== null };
};
const fakeView = () => {
  const cb: Record<string, () => void> = {}; const log: string[] = []; let curve: number[] = [];
  const v: TrainView = {
    setProgress: (p, t) => { log.push(`${p.toFixed(2)}:${t}`); }, setCurve: (h) => { curve = h.slice(); }, setRunning: (r) => { log.push(r ? "run" : "stop"); },
    onStart: (f) => { cb.start = f; }, onCancel: (f) => { cb.cancel = f; }, onSave: (f) => { cb.save = f; },
  };
  return { v, cb, log, curve: () => curve };
};

describe("train job", () => {
  it("reports progress each iteration and can be cancelled", () => {
    const prog: number[] = []; let n = 0;
    const r = runTrainJob({ sizes: [7, 8, 3], popSize: 8, iters: 6, episodes: 1, seed: 2 }, (p) => prog.push(p), () => ++n > 3);
    expect(prog.length).toBe(3); expect(r.cancelled).toBe(true); expect(r.history.length).toBe(3);
    expect("actuator.train" in actuatorJobs).toBe(true);
  });
  it("runs to the end when not cancelled", () => {
    const r = runTrainJob({ sizes: [7, 8, 3], popSize: 8, iters: 4, episodes: 1, seed: 2 }, () => {}, () => false);
    expect(r.cancelled).toBe(false); expect(r.weights.length).toBe(7 * 8 + 8 + 8 * 3 + 3);
  });
});
describe("TrainPanelController", () => {
  it("sends runJob / cancelJob and follows progress", () => {
    const f = fakeApi(), v = fakeView(); const c = new TrainPanelController(f.api, v.v);
    v.cb.start();
    expect(f.sent[0]).toEqual({ type: "runJob", job: "actuator.train", args: {} });
    f.emit({ type: "jobProgress", job: "actuator.train", progress: 0.5, metrics: { iteration: 5, best: -0.4 } });
    expect(v.curve()).toEqual([-0.4]);
    v.cb.cancel();
    expect(f.sent[1]).toEqual({ type: "cancelJob", job: "actuator.train" });
    c.dispose(); expect(f.hasListener()).toBe(false);
  });
  it("save writes the learned weights to the policy node", () => {
    const f = fakeApi(), v = fakeView(); new TrainPanelController(f.api, v.v);
    v.cb.save(); expect(f.sent.length).toBe(0);
    v.cb.start();
    f.emit({ type: "jobDone", job: "actuator.train", ok: true, result: { sizes: [7, 8, 3], weights: [1, 2], history: [-1, -0.5], cancelled: false } });
    v.cb.save();
    expect(f.sent.slice(1)).toEqual([{ type: "setParam", node: "policy", key: "weights", value: [1, 2] }, { type: "setParam", node: "policy", key: "sizes", value: [7, 8, 3] }]);
  });
});
