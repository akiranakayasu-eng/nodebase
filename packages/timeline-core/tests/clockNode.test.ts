import { describe, expect, it } from "vitest";
import { Player, createPlayerClock, timelineValuePlugin, findValueTrack, type Composition } from "../src";

const comp: Composition = { id: "show", name: "show", duration: 10, fps: 30, cues: [], tracks: [
  { id: "a", kind: "value", name: "scene", enabled: true, target: "app/scene", keys: [{ t: 0, v: 0 }, { t: 10, v: 10 }] },
  { id: "b", kind: "value", name: "off", enabled: false, target: "app/off", keys: [{ t: 0, v: 7 }] }] };
const mk = () => new Player({ schemaVersion: 1, compositions: [comp], queue: { enabled: false, loop: false } });

describe("createPlayerClock", () => {
  it("advances the player by real time, cuts a stalled step, and stops", () => {
    const p = mk(); let t = 0, fn: (() => void) | null = null; const ev: number[] = [];
    const c = createPlayerClock(p, { now: () => t, setTimer: (f) => { fn = f; return 1; }, clearTimer: () => { fn = null; }, onEvents: (e) => ev.push(e.length) });
    p.play(); c.start(); expect(c.running).toBe(true); t = 100; fn!(); expect(p.state.comps.show.time).toBeCloseTo(0.1);
    t = 60000; fn!(); expect(p.state.comps.show.time).toBeCloseTo(0.35); // cut to maxStep 0.25
    c.stop(); expect(c.running).toBe(false); expect(fn).toBeNull(); expect(ev.length).toBeGreaterThan(0);
  });
});
describe("timeline.value node", () => {
  const run = (p: Player | undefined, params: Record<string, unknown>) => { const nodes: Record<string, any> = {}; timelineValuePlugin(() => p).register({ registerNodeType: (d: any) => { nodes[d.type] = d; } } as never); const c: any = { inputs: {}, outputs: {}, state: {}, params, time: 0, dt: 0, rng: Math.random }; nodes["timeline.value"].evaluate(c); return (c.outputs.out as Float32Array)[0]; };
  it("outputs the track value at the playhead, picked by target / name / first track", () => {
    const p = mk(); p.goto(5); expect(run(p, { track: "app/scene" })).toBeCloseTo(5); expect(run(p, { track: "scene" })).toBeCloseTo(5); expect(run(p, {})).toBeCloseTo(5); expect(run(p, { comp: "show", track: "app/scene" })).toBeCloseTo(5);
  });
  it("is 0 when there is no player, composition or track (and a disabled track is not picked)", () => {
    const p = mk(); expect(run(undefined, {})).toBe(0); expect(run(p, { comp: "nope" })).toBe(0); expect(run(p, { track: "app/off" })).toBe(0); expect(findValueTrack(comp, "app/off")).toBeUndefined();
  });
});
