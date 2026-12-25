import { describe, it, expect } from "vitest";
import { editComposition, resolve, type Composition } from "../src";
const base = (): Composition => ({ id: "c", name: "C", duration: 0, fps: 30, cues: [], tracks: [], sequence: [{ id: "a", ref: "x", duration: 4 }, { id: "b", ref: "y", duration: 6 }] });
describe("comp edit and colours", () => {
  it("sets fps (clamped) and the length only when there are no scenes", () => {
    expect(editComposition(base(), { type: "comp", fps: 24 }).fps).toBe(24);
    expect(editComposition(base(), { type: "comp", fps: 1000 }).fps).toBe(240);
    expect(editComposition(base(), { type: "comp", duration: 99 }).duration).toBe(0);
    const e: Composition = { ...base(), sequence: [] }; expect(editComposition(e, { type: "comp", duration: 12 }).duration).toBe(12);
  });
  it("colours a scene and a marker and they reach the resolved clips and cues", () => {
    let c = editComposition(base(), { type: "segment", id: "a", color: 2 }); expect(resolve(c).clips[0].color).toBe(2); expect(resolve(c).cues.find((q) => q.id === "seq:a")!.color).toBe(2);
    c = editComposition(c, { type: "segment", id: "a", color: null }); expect(resolve(c).clips[0].color).toBeUndefined();
    c = editComposition(c, { type: "addCue", id: "m1", t: 1, color: 4 }); expect(c.cues[0].color).toBe(4);
    c = editComposition(c, { type: "cue", id: "m1", color: null }); expect(c.cues[0].color).toBeUndefined();
    c = editComposition(c, { type: "addSegment", id: "z", ref: "r", duration: 1, color: 1 }); expect(c.sequence!.at(-1)!.color).toBe(1);
  });
});
