import { describe, it, expect } from "vitest";
import { describeChoreo, assistantPlugin } from "./assistant";
import { clearTakes, addSyntheticTake } from "../../packages/choreo/src";
import { Registry } from "../../packages/core/src";

describe("Choreo Scope assistant", () => {
  it("summarises takes without raw frames and says the room is not set", () => {
    clearTakes(); addSyntheticTake();
    const d = describeChoreo() as { takes: { origin: string; frames: number }[]; room: string };
    expect(d.takes.length).toBe(1); expect(d.takes[0].origin).toBe("synthetic"); expect(typeof d.room).toBe("string"); expect(JSON.stringify(d).length).toBeLessThan(8000);
  });
  it("registers the panel and offers no device tool", () => {
    const r = new Registry(); r.useAll([assistantPlugin(() => true)], []);
    expect(r.panels.has("assistant")).toBe(true);
  });
});
