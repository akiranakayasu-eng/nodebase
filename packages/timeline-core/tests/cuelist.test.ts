import { describe, it, expect } from "vitest";
import { CueListPlayer, Chase } from "../src";
const looks: Record<string, Record<string, number>> = { a: { "f1.dim": 0, "f1.r": 0 }, b: { "f1.dim": 1, "f1.r": 1 }, c: { "f1.dim": 0.5 }, d: { "f2.dim": 1 } };
const R = (r: string) => looks[r] ?? {};
describe("CueListPlayer", () => {
  it("fades to the cue over its fade time after the delay, from what is on output", () => {
    const p = new CueListPlayer([{ id: "1", name: "A", ref: "a", fade: 0 }, { id: "2", name: "B", ref: "b", fade: 4, delay: 1 }], R);
    p.go(); expect(p.values()["f1.dim"]).toBe(0); p.go(); p.advance(0.5); expect(p.values()["f1.dim"]).toBe(0); expect(p.state().waiting).toBe(true);
    p.advance(0.5 + 2); expect(p.values()["f1.dim"]).toBeCloseTo(0.5); p.advance(2); expect(p.values()["f1.dim"]).toBe(1); expect(p.state().progress).toBe(1);
  });
  it("a Go in the middle of a fade starts from the current value", () => {
    const p = new CueListPlayer([{ id: "1", name: "A", ref: "a", fade: 0 }, { id: "2", name: "B", ref: "b", fade: 2 }, { id: "3", name: "C", ref: "a", fade: 2 }], R);
    p.go(); p.go(); p.advance(1); expect(p.values()["f1.dim"]).toBeCloseTo(0.5); p.go(); expect(p.values()["f1.dim"]).toBeCloseTo(0.5); p.advance(1); expect(p.values()["f1.dim"]).toBeCloseTo(0.25);
  });
  it("keeps values a cue does not mention (tracking) and adds new ones", () => {
    const p = new CueListPlayer([{ id: "1", name: "B", ref: "b", fade: 0 }, { id: "2", name: "C", ref: "c", fade: 0 }, { id: "3", name: "D", ref: "d", fade: 0 }], R);
    p.go(); p.go(); expect(p.values()).toEqual({ "f1.dim": 0.5, "f1.r": 1 }); p.go(); expect(p.values()["f2.dim"]).toBe(1); expect(p.values()["f1.r"]).toBe(1);
  });
  it("Follow goes on by itself after the fade; no Follow waits for Go; stops at the end", () => {
    const p = new CueListPlayer([{ id: "1", name: "A", ref: "a", fade: 1, follow: 2 }, { id: "2", name: "B", ref: "b", fade: 1 }, { id: "3", name: "C", ref: "c", fade: 0 }], R);
    p.go(); p.advance(2.9); expect(p.index).toBe(0); p.advance(0.2); expect(p.index).toBe(1); p.advance(100); expect(p.index).toBe(1);
    p.go(); expect(p.index).toBe(2); p.go(); expect(p.index).toBe(2); p.back(); expect(p.index).toBe(1);
  });
  it("zero-fade cues with Follow chain in one advance", () => {
    const p = new CueListPlayer([{ id: "1", name: "A", ref: "a", fade: 0, follow: 0 }, { id: "2", name: "B", ref: "b", fade: 0, follow: 0 }, { id: "3", name: "C", ref: "c", fade: 0 }], R);
    p.go(); p.advance(0.01); expect(p.index).toBe(2);
  });
});
describe("Chase", () => {
  it("steps with the BPM (120 BPM = 0.5 s per step) and wraps", () => {
    const c = new Chase([{ ref: "a" }, { ref: "b" }], R, { bpm: 120 }); c.start(); expect(c.values()["f1.dim"]).toBe(0); c.advance(0.5); expect(c.values()["f1.dim"]).toBe(1); c.advance(0.5); expect(c.values()["f1.dim"]).toBe(0);
  });
  it("does nothing while stopped; perBeat 2 doubles the rate", () => {
    const c = new Chase([{ ref: "a" }, { ref: "b" }], R, { bpm: 60, perBeat: 2 }); c.advance(10); expect(c.state().step).toBe(0); c.start(); c.advance(0.5); expect(c.state().step).toBe(1);
  });
  it("tap tempo: four taps 0.5 s apart give 120 BPM; a long gap starts again", () => {
    const c = new Chase([{ ref: "a" }], R); expect(c.tap(0)).toBeNull(); c.tap(0.5); c.tap(1); expect(c.tap(1.5)).toBeCloseTo(120); expect(c.tap(10)).toBeNull(); expect(c.tap(11)).toBeCloseTo(60);
  });
  it("an outside beat pulse moves to the next step; crossfade blends toward the next step at the end of a step", () => {
    const c = new Chase([{ ref: "a" }, { ref: "b" }], R, { bpm: 120, crossfade: 0.5 }); c.start(); c.beat(); expect(c.state().step).toBe(1);
    c.reset(); c.advance(0.125); expect(c.values()["f1.dim"]).toBe(0); c.advance(0.25); expect(c.values()["f1.dim"]).toBeCloseTo(0.5);
  });
});

import { linkCueListToTimeline, goOnMarkers } from "../src/cuelist";
describe("cue list <-> timeline links", () => {
  const cues = [{ id: "a", name: "A", ref: "x", fade: 0, call: "comp1" }, { id: "b", name: "B", ref: "x", fade: 0 }, { id: "c", name: "C", ref: "x", fade: 1, delay: 2, call: "comp2" }];
  it("calls the timeline when a cue with a call starts (after its delay)", () => {
    const l = new CueListPlayer(cues, () => ({})); const got: string[] = [];
    linkCueListToTimeline(l, (id) => { got.push(id); return [{ type: "comp" }]; }, () => {});
    l.go(); expect(got).toEqual(["comp1"]); l.go(); expect(got).toEqual(["comp1"]);
    l.go(); expect(got).toEqual(["comp1"]); l.advance(1); expect(got).toEqual(["comp1"]); l.advance(1.5); expect(got).toEqual(["comp1", "comp2"]); l.advance(5); expect(got.length).toBe(2);
  });
  it("Go on a marker named Go...", () => {
    const l = new CueListPlayer(cues, () => ({}));
    expect(goOnMarkers(l, [{ type: "cue", what: "reached", name: "Go next" }, { type: "cue", what: "reached", name: "other" }, { type: "cue", what: "stopped", name: "Go" }])).toBe(1);
    expect(l.index).toBe(0);
  });
});
