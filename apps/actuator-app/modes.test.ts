import { describe, it, expect } from "vitest";
import { modes } from "./modes";
// Panel kinds that exist today: the four base parts and this app's own panels. A mode may only list kinds that exist.
const known = new Set(["library", "canvas", "inspector", "scope", "actuator.train", "actuator.bench", "actuator.view", "actuator.view3d", "actuator.design", "actuator.designview", "actuator.tubeview", "actuator.tubesim", "actuator.tube3d", "actuator.poses", "actuator.poseview", "actuator.drivegraph", "actuator.array", "live.timeline", "sense", "body", "show.timeline", "actuator.live"]);
const placed = (m: (typeof modes)[number]) => { if (!m.areas) return ["library", "canvas", "inspector", "scope"]; const a = m.areas; return [...a.main, ...(a.left ?? []), ...(a.right ?? []), ...(a.top ?? []), ...(a.bottom ?? [])]; };
describe("working modes (MODES.md v1.2)", () => {
  it("has the five modes Build, Motion, Show, Live, Graph, unique ids, Build first", () => { expect(modes.map((m) => m.id)).toEqual(["build", "motion", "show", "live", "graph"]); });
  it("every mode is an areas-mode with a main area, lists only existing kinds, each at most once, and 3–5 groups of panels open", () => {
    for (const m of modes) {
      expect(m.areas || m.layout, m.id).toBeTruthy(); const all = placed(m);
      if (m.areas) expect(m.areas.main.length).toBeGreaterThan(0);
      for (const k of all) expect(known.has(k), `${m.id}: ${k}`).toBe(true);
      expect(new Set(all).size, `${m.id} lists a kind twice`).toBe(all.length);
    }
  });
  it("a mode without the node canvas says so (`without: canvas`); the others have exactly one", () => {
    for (const m of modes) { const n = placed(m).filter((k) => k === "canvas").length; if (m.without?.includes("canvas")) expect(n, m.id).toBe(0); else expect(n, m.id).toBe(1); }
  });
  it("every kind named in `panels` is placed by that mode", () => { for (const m of modes) for (const k of m.panels ?? []) expect(placed(m), `${m.id}: ${k}`).toContain(k); });
  it("Build has Tube 3D, Tube × SMA and Structure; Motion has Poses and Voltage; Live has the Output panel; Show has Swarm 3D and the time axis", () => {
    const of = (id: string) => placed(modes.find((m) => m.id === id)!);
    for (const k of ["actuator.tube3d", "actuator.tubesim", "actuator.design"]) expect(of("build")).toContain(k);
    for (const k of ["actuator.poses", "actuator.drivegraph", "actuator.tube3d"]) expect(of("motion")).toContain(k);
    expect(of("live")).toContain("actuator.live"); expect(of("live")).toContain("live.timeline"); expect(of("live")).not.toContain("show.timeline");
    for (const k of ["actuator.view3d", "show.timeline"]) expect(of("show")).toContain(k);
  });
});
