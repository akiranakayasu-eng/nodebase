import { describe, expect, it } from "vitest";
import { Player, sampleValue, type Composition, type Cue, type OutEvent, type Project } from "../src";

const cue = (id: string, t: number, type: Cue["type"] = "marker", repeat: Cue["repeat"] = { mode: "once" }): Cue => ({ id, t, name: id, type, repeat });
const comp = (id: string, duration: number, cues: Cue[] = [], extra: Partial<Composition> = {}): Composition => ({
  id, name: id, duration, fps: 30, cues,
  tracks: [
    { id: "v", kind: "value", name: "v", enabled: true, target: "x/level", keys: [{ t: 0, v: 0 }, { t: duration, v: 1 }] },
    { id: "f", kind: "flag", name: "f", enabled: true, target: "x/hit", flags: [{ t: 1, name: "hit", args: [1] }] },
  ], ...extra,
});
const proj = (comps: Composition[], queue = { enabled: false, loop: false }): Project => ({ schemaVersion: 1, compositions: comps, queue });
const kinds = (ev: OutEvent[]) => ev.filter((e) => e.type === "cue").map((e: any) => `${e.what}:${e.name}`);
const run = (p: Player, total: number, dt = 0.05) => { const out: OutEvent[] = []; for (let t = 0; t < total - 1e-9; t += dt) out.push(...p.advance(dt)); return out; };

describe("value tracks", () => {
  it("interpolates linearly and holds ends; step holds", () => {
    const tr = comp("a", 10).tracks[0] as any;
    expect(sampleValue(tr, 5)).toBeCloseTo(0.5); expect(sampleValue(tr, -1)).toBe(0); expect(sampleValue(tr, 99)).toBe(1);
    tr.keys[0].interp = "step"; expect(sampleValue(tr, 5)).toBe(0);
  });
});

describe("playback", () => {
  it("plays to the end once, fires a flag once, then stops", () => {
    const p = new Player(proj([comp("a", 3)])); p.play("a");
    const ev = run(p, 5);
    expect(ev.filter((e) => e.type === "flag")).toHaveLength(1);
    expect(ev.filter((e) => e.type === "comp" && e.what === "ended")).toHaveLength(1);
    expect(p.state.comps.a.playing).toBe(false);
  });
  it("is independent of how dt is sliced (same cue and flag events)", () => {
    const mk = () => new Player(proj([comp("a", 6, [cue("c1", 2, "stop"), cue("c2", 4, "marker", { mode: "loop", count: 2 })])]));
    const a = mk(); a.play("a"); const ea: OutEvent[] = [...a.advance(10)];
    const b = mk(); b.play("a"); const eb = run(b, 10, 0.01);
    expect(kinds(ea)).toEqual(kinds(eb));
    expect(ea.filter((e) => e.type === "flag").length).toBe(eb.filter((e) => e.type === "flag").length);
  });
});

describe("cues", () => {
  it("a stop cue pauses on arrival and play resumes past it", () => {
    const p = new Player(proj([comp("a", 6, [cue("s", 2, "stop")])])); p.play("a");
    expect(kinds(p.advance(5))).toEqual(["reached:s", "stopped:s"]);
    expect(p.state.comps.a.time).toBeCloseTo(2); expect(p.state.comps.a.playing).toBe(false);
    p.play("a"); const ev = p.advance(1);
    expect(kinds(ev)).toEqual([]); expect(p.state.comps.a.time).toBeCloseTo(3);
  });
  it("a marker cue does nothing to playback", () => {
    const p = new Player(proj([comp("a", 6, [cue("m", 2)])])); p.play("a");
    expect(kinds(p.advance(3))).toEqual(["reached:m"]); expect(p.state.comps.a.playing).toBe(true);
  });
  it("loop cue repeats the region up to the next cue `count` passes, then continues", () => {
    const p = new Player(proj([comp("a", 10, [cue("l", 2, "marker", { mode: "loop", count: 3 }), cue("n", 4)])])); p.play("a");
    const ev = run(p, 20); const k = kinds(ev);
    expect(k.filter((x) => x === "looped:l")).toHaveLength(2); expect(k).toContain("loop-end:l"); expect(k).toContain("reached:n");
    expect(k.indexOf("reached:n")).toBeGreaterThan(k.indexOf("loop-end:l"));
  });
  it("loop cue with no later cue loops up to the composition end", () => {
    const p = new Player(proj([comp("a", 6, [cue("l", 4, "marker", { mode: "loop", count: 2 })])])); p.play("a");
    const k = kinds(run(p, 30)); expect(k.filter((x) => x === "looped:l")).toHaveLength(1);
    expect(p.state.comps.a.playing).toBe(false);
  });
  it("infinite loop never ends; disabling cues or jumping to the next cue breaks it", () => {
    const p = new Player(proj([comp("a", 10, [cue("l", 2, "marker", { mode: "infinite" }), cue("n", 4)])])); p.play("a");
    run(p, 30); expect(p.state.comps.a.playing).toBe(true); expect(p.state.comps.a.time).toBeLessThan(4 + 1e-6);
    p.nextCue("a"); p.state.comps.a.at = undefined; // jump to n, which is a plain marker
    expect(p.state.comps.a.loopRegion).toBeUndefined(); run(p, 20); expect(p.state.comps.a.playing).toBe(false);
    const q = new Player(proj([comp("a", 10, [cue("l", 2, "marker", { mode: "infinite" }), cue("n", 4)])])); q.play("a"); run(q, 3);
    q.setCuesEnabled(false); run(q, 20); expect(q.state.comps.a.playing).toBe(false);
  });
  it("jump by index (1-based) and name; playCue starts playing from there", () => {
    const p = new Player(proj([comp("a", 10, [cue("x", 3), cue("y", 6)])]));
    p.jumpToCue({ index: 2 }, "a"); expect(p.state.comps.a.time).toBe(6); expect(p.state.comps.a.playing).toBe(false);
    p.playCue({ name: "x" }, "a"); expect(p.state.comps.a.time).toBe(3); expect(p.state.comps.a.playing).toBe(true);
    expect(p.jumpToCue({ name: "nope" }, "a")).toEqual([]);
  });
  it("resetCueStates forgets loop progress", () => {
    const p = new Player(proj([comp("a", 6, [cue("l", 2, "marker", { mode: "loop", count: 2 })])])); p.play("a"); run(p, 3);
    p.resetCueStates("a"); expect(p.state.comps.a.cueStates).toEqual({});
  });
});

describe("compositions and queue", () => {
  it("queue plays compositions in order and loops from the first", () => {
    const p = new Player(proj([comp("a", 2), comp("b", 2)], { enabled: true, loop: true })); p.play("a");
    const ev = run(p, 5); const q = ev.filter((e) => e.type === "comp" && e.what.startsWith("queue")).map((e: any) => e.what);
    expect(q).toEqual(["queue-next", "queue-restart"]);
  });
  it("without queue loop the last composition ends the run", () => {
    const p = new Player(proj([comp("a", 1), comp("b", 1)], { enabled: true, loop: false })); p.play("a"); run(p, 5);
    expect(Object.values(p.state.comps).some((c) => c.playing)).toBe(false);
  });
  it("triggerComp stops the others and starts at 0; next/prev follow list order", () => {
    const p = new Player(proj([comp("a", 5), comp("b", 5), comp("c", 5)])); p.play("a"); p.advance(1);
    p.triggerNextComp(); expect(p.state.current).toBe("b"); expect(p.state.comps.a.playing).toBe(false);
    p.triggerPrevComp(); expect(p.state.current).toBe("a"); expect(p.state.comps.a.time).toBe(0);
  });
  it("loop range (working range) loops playback inside the range", () => {
    const p = new Player(proj([comp("a", 10, [], { loopRange: [2, 4] })])); p.goto(2, "a"); p.play("a"); run(p, 9);
    expect(p.state.comps.a.playing).toBe(true); const t = p.state.comps.a.time; expect(t).toBeGreaterThanOrEqual(2); expect(t).toBeLessThanOrEqual(4);
  });
  it("goto/scrub emits the current values", () => {
    const p = new Player(proj([comp("a", 10)])); const ev = p.gotoNormalized(0.5, "a");
    expect(ev).toEqual([{ type: "value", comp: "a", track: "v", target: "x/level", value: 0.5 }]);
  });
});
