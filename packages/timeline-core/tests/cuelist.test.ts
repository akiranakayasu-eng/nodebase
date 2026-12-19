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

import { nextCueNumber, cueNumberLabel, findCueByNumber } from "../src";
const mk = (ids: string[]) => ids.map((id) => ({ id, name: id, ref: "a", fade: 0 }));
describe("CueListPlayer: where we are survives list edits, Back does not Follow, cue numbers, stop", () => {
  it("removing a cue before the current one keeps the current cue (held by id)", () => {
    const p = new CueListPlayer(mk(["a", "b", "c", "d"]), R); p.goto(2); expect(p.currentCue!.id).toBe("c");
    p.cues.splice(0, 1); expect(p.index).toBe(1); expect(p.currentCue!.id).toBe("c"); p.go(); expect(p.currentCue!.id).toBe("d");
  });
  it("adding a cue before the current one keeps the current cue; Go goes to the one after it", () => {
    const p = new CueListPlayer(mk(["a", "b", "c"]), R); p.goto(1); p.cues.splice(0, 0, { id: "x", name: "x", ref: "a", fade: 0 });
    expect(p.currentCue!.id).toBe("b"); p.go(); expect(p.currentCue!.id).toBe("c");
  });
  it("removing the current cue: no cue is current, Go lands on the cue that took its place, Back on the one before", () => {
    const p = new CueListPlayer(mk(["a", "b", "c", "d"]), R); p.goto(1); p.cues.splice(1, 1); expect(p.index).toBe(-1);
    p.go(); expect(p.currentCue!.id).toBe("c");
    const q = new CueListPlayer(mk(["a", "b", "c", "d"]), R); q.goto(2); q.cues.splice(2, 1); q.back(); expect(q.currentCue!.id).toBe("b");
  });
  it("Back lands without arming the cue's Follow (it used to run on again at once)", () => {
    const cues = [{ id: "1", name: "1", ref: "a", fade: 0, follow: 0 }, { id: "2", name: "2", ref: "b", fade: 0 }, { id: "3", name: "3", ref: "c", fade: 0 }];
    const p = new CueListPlayer(cues, R); p.goto(2); p.back(); p.advance(0.1); p.advance(5); expect(p.currentCue!.id).toBe("2");
    p.back(); p.advance(5); expect(p.currentCue!.id).toBe("1");
    p.go(); p.back(); p.advance(1); expect(p.currentCue!.id).toBe("1");
  });
  it("cue numbers: unnumbered cues count from 1; an inserted cue gets a number in between (12 / 13 -> 12.5 -> 12.3, the shortest number that fits)", () => {
    const c = mk(["a", "b"]); expect(nextCueNumber(c, 1)).toBe(3); expect(nextCueNumber(c, -1)).toBe(0.5);
    const n = [{ ...mk(["a"])[0], num: 12 }, { ...mk(["b"])[0], num: 13 }]; expect(nextCueNumber(n, 0)).toBe(12.5);
    const m = [n[0], { ...mk(["x"])[0], num: 12.5 }, n[1]]; expect(nextCueNumber(m, 0)).toBe(12.3); expect(nextCueNumber(m, 1)).toBe(12.8);
    const w = [{ ...mk(["a"])[0], num: 12 }, { ...mk(["b"])[0], num: 20 }]; expect(nextCueNumber(w, 0)).toBe(13);
    expect(cueNumberLabel(12.5)).toBe("12.5"); expect(cueNumberLabel(12)).toBe("12");
  });
  it("Go To Cue jumps by number (12.5), returns -1 and does nothing for an unknown number", () => {
    const c = [{ id: "a", name: "a", ref: "a", fade: 0, num: 12 }, { id: "b", name: "b", ref: "b", fade: 0, num: 12.5 }, { id: "c", name: "c", ref: "c", fade: 0, num: 13 }];
    const p = new CueListPlayer(c, R); expect(p.gotoNumber(12.5)).toBe(1); expect(p.currentCue!.id).toBe("b"); expect(p.gotoNumber(99)).toBe(-1); expect(p.currentCue!.id).toBe("b"); expect(findCueByNumber(c, 13)).toBe(2);
  });
  it("stop() freezes the fade where it is and cancels the Follow", () => {
    const p = new CueListPlayer([{ id: "1", name: "1", ref: "a", fade: 0 }, { id: "2", name: "2", ref: "b", fade: 4, follow: 0 }, { id: "3", name: "3", ref: "c", fade: 0 }], R);
    p.go(); p.go(); p.advance(2); const v = p.values()["f1.dim"]; expect(v).toBeCloseTo(0.5); p.stop(); p.advance(10); expect(p.values()["f1.dim"]).toBeCloseTo(v); expect(p.currentCue!.id).toBe("2");
  });
});

describe("CueListState.left", () => {
  it("counts down delay and fade, then 0", () => {
    const p = new CueListPlayer([{ id: "a", name: "A", ref: "x", fade: 2, delay: 1 }], () => ({ v: 1 }));
    expect(p.state().left).toBe(0); p.go(); expect(p.state().left).toBeCloseTo(3, 6); p.advance(1.5); expect(p.state().left).toBeCloseTo(1.5, 6); p.advance(5); expect(p.state().left).toBe(0);
  });
});

describe("Fade Up / Fade Down", () => {
  const L: Record<string, Record<string, number>> = { lo: { up: 0, dn: 1 }, hi: { up: 1, dn: 0 } };
  it("values going up use fade/delay, values going down use fadeDown/delayDown", () => {
    const p = new CueListPlayer([{ id: "a", name: "A", ref: "lo", fade: 0 }, { id: "b", name: "B", ref: "hi", fade: 2, fadeDown: 4, delayDown: 1 }], (r) => L[r]);
    p.go(); p.go(); p.advance(1); let v = p.values(); expect(v.up).toBeCloseTo(0.5, 6); expect(v.dn).toBeCloseTo(1, 6);
    p.advance(1); v = p.values(); expect(v.up).toBeCloseTo(1, 6); expect(v.dn).toBeCloseTo(1 - 1 / 4, 6);
    p.advance(3); v = p.values(); expect(v.dn).toBeCloseTo(0, 6); expect(p.state().left).toBe(0);
  });
  it("without the Down fields everything fades as before", () => {
    const p = new CueListPlayer([{ id: "a", name: "A", ref: "lo", fade: 0 }, { id: "b", name: "B", ref: "hi", fade: 2 }], (r) => L[r]);
    p.go(); p.go(); p.advance(1); const v = p.values(); expect(v.up).toBeCloseTo(0.5, 6); expect(v.dn).toBeCloseTo(0.5, 6);
  });
});

describe("freezeCueNumbers", () => {
  it("gives unnumbered cues their number once, so inserting 1.5 or removing a cue never renumbers the others", async () => {
    const { freezeCueNumbers, cueNumber, nextCueNumber, findCueByNumber } = await import("../src/cuelist");
    const cues = [{ id: "a", name: "A", ref: "x", fade: 1 }, { id: "b", name: "B", ref: "x", fade: 1 }, { id: "c", name: "C", ref: "x", fade: 1 }] as import("../src/cuelist").CueItem[];
    expect(freezeCueNumbers(cues)).toBe(3); expect(freezeCueNumbers(cues)).toBe(0);
    const q = nextCueNumber(cues, 0); expect(q).toBe(1.5); cues.splice(1, 0, { id: "n", name: "N", ref: "x", fade: 1, num: q });
    expect(cues.map((_, i) => cueNumber(cues, i))).toEqual([1, 1.5, 2, 3]); expect(findCueByNumber(cues, 3)).toBe(3);
    cues.splice(0, 1); expect(cues.map((_, i) => cueNumber(cues, i))).toEqual([1.5, 2, 3]);
  });
});
