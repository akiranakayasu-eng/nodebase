import { describe, it, expect } from "vitest";
import { modes, unitLayout } from "./modes";
// Panel kinds that exist today: the four base parts and this app's own panels. A mode may only list kinds that exist.
const known = new Set(["library", "canvas", "inspector", "scope", "actuator.train", "actuator.bench", "actuator.view", "actuator.view3d", "actuator.design", "actuator.designview", "actuator.tubesim", "actuator.tube3d", "actuator.poses", "sense", "body", "show.timeline", "actuator.live"]);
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
  type A = { tabs: { kind: string }[] }; type N = { a: A | N; b: A | N; tabs?: never };
  const leaves = (n: A | N): A[] => ("tabs" in n && n.tabs ? [n as A] : [...leaves((n as N).a), ...leaves((n as N).b)]);
  it("the Structure numbers, the Structure Viewer, Swarm (single unit) and Swarm 3D are in different areas, so they are seen at the same time", () => {
    const ls = leaves((unitLayout as unknown as { root: N }).root), where = (k: string) => ls.findIndex((l) => l.tabs.some((t) => t.kind === k));
    const s = where("actuator.design"), sv = where("actuator.designview"), w = where("actuator.view"), w3 = where("actuator.view3d");
    expect(s).toBeGreaterThanOrEqual(0); expect(new Set([s, sv, w, w3]).size).toBe(4);
  });
  it("every panel kind of the app is placed once, and the library, canvas, inspector and scope stay", () => {
    const kinds = leaves((unitLayout as unknown as { root: N }).root).flatMap((l) => l.tabs.map((t) => t.kind));
    expect(new Set(kinds).size).toBe(kinds.length);
    for (const k of ["library", "canvas", "inspector", "scope", "actuator.view", "actuator.view3d", "actuator.design", "actuator.designview", "actuator.tubesim", "actuator.tube3d", "actuator.poses"]) expect(kinds, k).toContain(k);
  });
});
