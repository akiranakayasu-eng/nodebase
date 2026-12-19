import { describe, expect, it } from "vitest";
import { CueListPlayer } from "../../timeline-core/src";
import { recordCueEdit } from "../src/CueListPanel";

describe("recordCueEdit", () => {
  it("returns true only when the cue list changed, and freezes numbers first", () => {
    const p = new CueListPlayer([{ id: "a", name: "A", ref: "x", fade: 1 }, { id: "b", name: "B", ref: "x", fade: 1 }] as never);
    expect(recordCueEdit(p, () => {})).toBe(false);
    expect(recordCueEdit(p, () => { p.cues[0].name = "A2"; })).toBe(true);
    expect(p.cues.every((c) => typeof c.num === "number")).toBe(true);
  });
});
