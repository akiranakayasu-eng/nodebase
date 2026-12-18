import { describe, expect, it } from "vitest";
import { Player, materialize, moveSegment, resolve, segmentStarts, segmentsFromLane0, setSegmentDuration, setSegmentHold, type Composition, type OutEvent, type Project, type Segment } from "../src";

const segs = (): Segment[] => [{ id: "a", ref: "scene.a", duration: 4 }, { id: "b", ref: "scene.b", duration: 6, hold: true }, { id: "c", ref: "scene.c", duration: 2 }];
const comp = (extra: Partial<Composition> = {}): Composition => ({ id: "m", name: "main", duration: 0, fps: 30, cues: [], tracks: [], sequence: segs(), ...extra });
const proj = (c: Composition): Project => ({ schemaVersion: 1, compositions: [c], queue: { enabled: false, loop: false } });

describe("sequence <-> timeline", () => {
  it("lays segments back to back and makes a stop cue for each Go-wait", () => {
    expect(segmentStarts(segs())).toEqual([0, 4, 10]);
    const r = resolve(comp());
    expect(r.duration).toBe(12);
    expect(r.cues.map((c) => [c.name, c.t, c.type])).toEqual([["a", 0, "marker"], ["b", 4, "stop"], ["c", 10, "marker"]]);
    expect(r.clips.filter((c) => c.lane === 0).map((c) => [c.id, c.start, c.duration])).toEqual([["a", 0, 4], ["b", 4, 6], ["c", 10, 2]]);
  });
  it("round-trips without losing information (ids, refs, durations, Go-waits, labels)", () => {
    const s: Segment[] = [{ id: "a", ref: "x", duration: 1.5, label: "Intro" }, { id: "b", ref: "y", duration: 3, hold: true }];
    const r = resolve(comp({ sequence: s })), back = segmentsFromLane0(r.clips, r.cues);
    expect(back.problems).toEqual([]); expect(back.segments).toEqual(s);
  });
  it("reports gaps and overlaps that a sequence cannot hold", () => {
    const { problems } = segmentsFromLane0([{ id: "a", ref: "x", lane: 0, start: 0, duration: 2 }, { id: "b", ref: "y", lane: 0, start: 3, duration: 1 }, { id: "c", ref: "z", lane: 0, start: 3.5, duration: 1 }], []);
    expect(problems).toHaveLength(2);
  });
  it("edits (reorder, resize, Go-wait) change the source and the view follows", () => {
    let s = moveSegment(segs(), 2, 0); expect(s.map((x) => x.id)).toEqual(["c", "a", "b"]);
    s = setSegmentDuration(s, "c", 5); s = setSegmentHold(s, "a", true);
    const r = resolve(comp({ sequence: s })); expect(r.clips.map((c) => [c.id, c.start])).toEqual([["c", 0], ["a", 5], ["b", 9]]);
    expect(r.cues.find((c) => c.name === "a")!.type).toBe("stop");
  });
  it("an anchored overlay follows its segment; a free overlay stays; overlays can run in parallel", () => {
    const c = comp({ clips: [{ id: "col", ref: "color.warm", lane: 1, start: 0, duration: 3, anchor: { segment: "b", offset: 1 } }, { id: "free", ref: "motion", lane: 2, start: 2, duration: 20 }] });
    let r = resolve(c); expect(r.clips.find((x) => x.id === "col")!.start).toBe(5); expect(r.duration).toBe(22);
    r = resolve({ ...c, sequence: moveSegment(segs(), 1, 0) }); expect(r.clips.find((x) => x.id === "col")!.start).toBe(1);
    expect(r.clips.find((x) => x.id === "free")!.start).toBe(2);
  });
  it("keeps the user's own cues when the sequence changes", () => {
    const own = { id: "u", t: 1, name: "u", type: "marker" as const, repeat: { mode: "once" as const } };
    const r = resolve(comp({ cues: [own, { id: "seq:old", t: 99, name: "old", type: "stop", repeat: { mode: "once" } }] }));
    expect(r.cues.map((x) => x.id)).toEqual(["seq:a", "u", "seq:b", "seq:c"]);
  });
  it("the Player plays the sequence: stops at a Go-wait, Go continues, ends at the total length", () => {
    const p = new Player(proj(comp())); const ev: OutEvent[] = []; p.play("m");
    for (let i = 0; i < 400; i++) ev.push(...p.advance(0.05));
    expect(p.state.comps.m.time).toBeCloseTo(4); expect(p.state.comps.m.playing).toBe(false);
    p.play("m"); for (let i = 0; i < 400; i++) ev.push(...p.advance(0.05));
    expect(ev.filter((e) => e.type === "cue" && e.what === "reached").map((e: any) => e.name)).toEqual(["a", "b", "c"]);
    expect(ev.some((e) => e.type === "comp" && e.what === "ended")).toBe(true);
    expect(materialize(comp()).duration).toBe(12);
  });
  it("jump to a segment by name", () => {
    const p = new Player(proj(comp())); p.jumpToCue({ name: "c" }, "m"); expect(p.state.comps.m.time).toBe(10);
  });
});
