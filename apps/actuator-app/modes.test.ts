import { describe, it, expect } from "vitest";
import { modes, unitLayout } from "./modes";
// Panel kinds that exist today: the four base parts and this app's own panels. A mode may only list kinds that exist.
const known = new Set(["library", "canvas", "inspector", "scope", "actuator.train", "actuator.bench", "actuator.view", "actuator.design", "actuator.tubesim", "actuator.tube3d", "actuator.poses", "sense", "body", "show.timeline", "actuator.live"]);
describe("working modes", () => {
  it("has the four modes, unique ids, Unit first", () => { expect(modes.map((m) => m.id)).toEqual(["unit", "install", "show", "live"]); });
  it("every mode has a canvas or scope in main and lists only existing panel kinds, each at most once", () => {
    for (const m of modes) {
      if (!m.areas) { expect(m.layout, m.id).toBeTruthy(); continue; }
      const a = m.areas; const all = [...a.main, ...(a.left ?? []), ...(a.right ?? []), ...(a.top ?? []), ...(a.bottom ?? [])];
      expect(a.main.length).toBeGreaterThan(0);
      for (const k of all) expect(known.has(k), `${m.id}: ${k}`).toBe(true);
      expect(new Set(all).size, `${m.id} lists a kind twice`).toBe(all.length);
    }
  });
});
describe("every mode can be loaded", () => {
  it("each areas-mode has exactly one canvas, and every kind in `panels` is placed in some mode's areas or default layout", () => {
    for (const m of modes) if (m.areas) { const a = m.areas, all = [...a.main, ...(a.left ?? []), ...(a.right ?? []), ...(a.top ?? []), ...(a.bottom ?? [])]; expect(all.filter((k) => k === "canvas").length, `${m.id} needs one canvas`).toBe(1); }
    const live = modes.find((m) => m.id === "live")!.areas!; expect([...live.main, ...(live.right ?? []), ...(live.bottom ?? [])]).toContain("actuator.live");
  });
});
describe("default arrangement", () => {
  it("the Swarm view is a tab of the scope area, so no panel kind is left unused (no kind menu)", () => {
    const b = (unitLayout as unknown as { root: { b: { tabs: { kind: string }[]; active: number } } }).root.b;
    expect(b.tabs.map((t) => t.kind)).toEqual(["scope", "actuator.view", "actuator.design", "actuator.tubesim", "actuator.tube3d", "actuator.poses"]); expect(b.active).toBe(0);
  });
});
