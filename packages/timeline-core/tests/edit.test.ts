import { describe, it, expect } from "vitest";
import { Player, editComposition, resolve, type Composition, type Project } from "../src";
const base = (): Composition => ({ id: "c", name: "C", duration: 0, fps: 30, cues: [], tracks: [], sequence: [{ id: "a", ref: "x", duration: 4 }, { id: "b", ref: "y", duration: 6, hold: true }] });
describe("editComposition", () => {
  it("changes a scene's length and the cues / duration follow", () => {
    const c = editComposition(base(), { type: "segment", id: "a", duration: 10 }); const r = resolve(c);
    expect(r.duration).toBe(16); expect(r.cues.find((q) => q.id === "seq:b")!.t).toBe(10);
  });
  it("hold, label, move, add and remove scenes", () => {
    let c = editComposition(base(), { type: "segment", id: "a", hold: true, label: "Intro" }); expect(c.sequence![0]).toMatchObject({ hold: true, label: "Intro" });
    c = editComposition(c, { type: "moveSegment", id: "b", to: 0 }); expect(c.sequence!.map((s) => s.id)).toEqual(["b", "a"]);
    c = editComposition(c, { type: "addSegment", ref: "z", duration: 2, index: 1 }); expect(c.sequence!.map((s) => s.ref)).toEqual(["y", "z", "x"]);
    c = editComposition(c, { type: "removeSegment", id: "b" }); expect(c.sequence!.length).toBe(2);
  });
  it("reordering keeps each scene's length / Wait / name, lays the starts out again with no gaps, and leaves markers at their times", () => {
    let c = editComposition(base(), { type: "segment", id: "a", label: "Intro" }); c = editComposition(c, { type: "addCue", id: "m1", t: 5 });
    const before = resolve(c).cues.find((q) => q.id === "m1")!.t;
    c = editComposition(c, { type: "moveSegment", id: "b", to: 0 }); const r = resolve(c);
    expect(c.sequence!.map((s) => [s.id, s.duration, !!s.hold, s.label ?? ""])).toEqual([["b", 6, true, ""], ["a", 4, false, "Intro"]]);
    expect(r.cues.find((q) => q.id === "seq:a")!.t).toBe(6); expect(r.cues.find((q) => q.id === "m1")!.t).toBe(before); expect(r.duration).toBe(10);
  });
  it("a scene length can never be 0 or negative", () => { expect(editComposition(base(), { type: "segment", id: "a", duration: -3 }).sequence![0].duration).toBeGreaterThan(0); });
  it("markers: add, rename, move (sorted), kind, remove; scene cues cannot be edited", () => {
    let c = editComposition(base(), { type: "addCue", t: 5, name: "Hit" }); c = editComposition(c, { type: "addCue", t: 1 });
    expect(c.cues.map((q) => q.t)).toEqual([1, 5]); const id = c.cues[1].id;
    c = editComposition(c, { type: "cue", id, t: 0.5, name: "Hit!", kind: "stop" }); expect(c.cues[0]).toMatchObject({ id, t: 0.5, name: "Hit!", type: "stop" });
    expect(editComposition(c, { type: "cue", id: "seq:a", t: 3 })).toBe(c); expect(editComposition(c, { type: "removeCue", id: "seq:a" })).toBe(c);
    expect(editComposition(c, { type: "removeCue", id }).cues.length).toBe(1);
  });
  it("overlay clips: move / resize; an edit of a scene-lane clip is refused", () => {
    const c0: Composition = { ...base(), clips: [{ id: "k", ref: "r", lane: 1, start: 1, duration: 2, anchor: { segment: "a", offset: 1 } }] };
    const c = editComposition(c0, { type: "clip", id: "k", start: 7, duration: 3 }); expect(c.clips![0]).toMatchObject({ start: 7, duration: 3 }); expect(c.clips![0].anchor).toBeUndefined();
    expect(editComposition(c0, { type: "clip", id: "a", start: 1 })).toBe(c0);
  });
});
describe("Player.edit", () => {
  it("edits in place (the app's Project object stays the same), keeps the playhead inside the new length", () => {
    const project: Project = { schemaVersion: 1, compositions: [base()], queue: { enabled: false, loop: false } }; const p = new Player(project);
    p.goto(9); p.edit("c", { type: "segment", id: "b", duration: 1 }); expect(p.project).toBe(project); expect(project.compositions[0].sequence![1].duration).toBe(1); expect(p.state.comps.c.time).toBe(5);
  });
});

describe("tracks, keyframes, loop range", () => {
  const withTracks = (): Composition => ({ id: "c", name: "C", duration: 10, fps: 30, cues: [], tracks: [{ id: "v", kind: "value", name: "V", enabled: true, target: "x", keys: [{ t: 0, v: 0 }, { t: 10, v: 10 }] }, { id: "w", kind: "value", name: "W", enabled: true, target: "y", keys: [{ t: 0, v: 5 }] }] });
  it("mute and solo decide which tracks are output", () => {
    const project: Project = { schemaVersion: 1, compositions: [withTracks()], queue: { enabled: false, loop: false } }; const p = new Player(project);
    const tracks = () => p.advance(0.5).filter((e) => e.type === "value").map((e) => (e as { track: string }).track).sort().join(",");
    p.play("c"); expect(tracks()).toBe("v,w"); p.edit("c", { type: "track", id: "w", enabled: false }); expect(tracks()).toBe("v");
    p.edit("c", { type: "track", id: "w", enabled: true }); p.edit("c", { type: "track", id: "w", solo: true }); expect(tracks()).toBe("w"); p.edit("c", { type: "track", id: "w", solo: false }); expect(tracks()).toBe("v,w");
  });
  it("keyframes: add (replaces same time), change by index (kept sorted), remove", () => {
    let c = editComposition(withTracks(), { type: "addKey", track: "v", t: 5, v: 2, interp: "step" }); expect(c.tracks[0].kind === "value" && c.tracks[0].keys.map((k) => k.t)).toEqual([0, 5, 10]);
    c = editComposition(c, { type: "addKey", track: "v", t: 5, v: 3 }); expect(c.tracks[0].kind === "value" && c.tracks[0].keys.find((k) => k.t === 5)!.v).toBe(3);
    c = editComposition(c, { type: "key", track: "v", index: 1, t: 12, v: 1 }); expect(c.tracks[0].kind === "value" && c.tracks[0].keys.map((k) => k.t)).toEqual([0, 10, 12]);
    c = editComposition(c, { type: "removeKey", track: "v", index: 0 }); expect(c.tracks[0].kind === "value" && c.tracks[0].keys.length).toBe(2);
  });
  it("loop range set, normalised, cleared; an empty range is refused", () => {
    let c = editComposition(withTracks(), { type: "loop", range: [6, 2] }); expect(c.loopRange).toEqual([2, 6]); expect(editComposition(c, { type: "loop", range: [3, 3] })).toBe(c); expect(editComposition(c, { type: "loop", range: null }).loopRange).toBeUndefined();
  });
});
