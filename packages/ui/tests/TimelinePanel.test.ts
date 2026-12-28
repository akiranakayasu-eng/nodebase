import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { TimelinePanel } from "../src/TimelinePanel";
import type { Composition } from "../../timeline-core/src";

const comp: Composition = {
  id: "m", name: "main", duration: 0, fps: 30, tracks: [{ id: "v", kind: "value", name: "level", enabled: true, target: "x/level", keys: [{ t: 0, v: 0 }, { t: 12, v: 1 }] }, { id: "f", kind: "flag", name: "hits", enabled: true, target: "x/hit", flags: [{ t: 3, name: "hit" }] }],
  cues: [{ id: "u", t: 2, name: "mine", type: "marker", repeat: { mode: "loop", count: 3 } }],
  sequence: [{ id: "a", ref: "s.a", duration: 4, label: "Intro" }, { id: "b", ref: "s.b", duration: 6, hold: true }, { id: "c", ref: "s.c", duration: 2 }],
  clips: [{ id: "col", ref: "color.warm", lane: 1, start: 0, duration: 3, anchor: { segment: "b", offset: 1 } }],
};
const noop = () => {};
const html = (time: number, playing = false, selected: string | null = null) => renderToStaticMarkup(createElement(TimelinePanel, { composition: comp, time, playing, onSeek: noop, onJumpToCue: noop, onTogglePlay: noop, selectedClip: selected }));
const strip = (h: string) => h.replace(/<button[^>]*data-testid="timeline-panel-play"[^>]*>(?:<span[^>]*>[^<]*<\/span>|[^<]*)<\/button>/, "<play/>").replace(/data-testid="timeline-panel-playhead"[^>]*>/, "").replace(/<button[^>]*data-testid="timeline-panel-clock"[^>]*>[^<]*<\/button>/, "").replace(/<span data-testid="timeline-panel-readout-[a-z]+"[^>]*>[^<]*<\/span>/g, "").replace(/<line [^>]*y2="24" stroke="var\(--nb-accent\)" stroke-width="2"><\/line>/, "").replace(/data-selected="1"/g, "").replace(/outline:[^;"]*(;|")/g, "").replace(/<span style="grid-area:1 \/ 1;white-space:nowrap">(Play|Pause)<\/span>/, "").replace(/ +/g, " ").replace(/ >/g, ">").replace(/(background|border):[^;"]*(;|")/g, "");

describe("TimelinePanel", () => {
  const h = html(5);
  it("shows scenes, an overlay, cues (marker, stop, loop), tracks and a playhead", () => {
    for (const id of ["clip-a", "clip-b", "clip-c", "clip-col", "cue-seq:b", "cue-u", "track-v", "track-f", "playhead"]) expect(h, id).toContain(`timeline-panel-${id}`);
    expect(h).toContain('data-cue-type="stop"'); expect(h).toContain("mine ×3"); expect(h).toContain("Intro");
  });
  it("two scenes' clips are placed back to back in proportion (b starts where a ends)", () => {
    const left = (id: string) => Number(new RegExp(`clip-${id}"[^>]*style="[^"]*left:([0-9.]+)px`).exec(h)![1]);
    const w = (id: string) => Number(new RegExp(`clip-${id}"[^>]*style="[^"]*width:([0-9.]+)px`).exec(h)![1]);
    expect(left("b") - left("a")).toBeCloseTo(w("a") + 1, 0);
  });
  it("STAB1: playing, time and selection change nothing about where the other parts sit", () => {
    expect(strip(html(0))).toEqual(strip(html(9.7, true, "b")));
  });
  it("the playhead follows time", () => { const x = (t: number) => Number(/playhead"[^>]*style="position:absolute;left:([0-9.-]+)px/.exec(html(t))![1]); expect(x(8)).toBeGreaterThan(x(2)); });
  it("every row has a fixed height regardless of content", () => { expect(h.match(/height:(28|52|24)px/g)!.length).toBeGreaterThanOrEqual(8); });
});
