import { describe, it, expect } from "vitest";
import { project, floorHit, drawStage, defaultCamera, decodeSlots, collectFixtures, stagePanel, createLightingPlugin, makeFixtureNodeType, sampleRgbMode } from "../src/index";
import type { Ctx2D, StageFixture } from "../src/index";
import { Patch } from "../../patch/src/index";
import { Registry, type PanelApi } from "../../core/src";

function recorder() {
  const calls: string[] = [];
  const ctx: Ctx2D = {
    fillStyle: "", strokeStyle: "", lineWidth: 1, globalAlpha: 1,
    clearRect: () => calls.push("clear"), fillRect: () => calls.push("fillRect"),
    beginPath: () => calls.push("begin"), moveTo: () => calls.push("move"), lineTo: () => calls.push("line"), closePath: () => calls.push("close"),
    arc: () => calls.push("arc"), fill: () => calls.push("fill"), stroke: () => calls.push("stroke"),
  };
  return { ctx, calls };
}

describe("project / floorHit", () => {
  const cam = defaultCamera(400, 300);
  it("puts the world origin inside the screen and higher points higher up", () => {
    const o = project([0, 0, 0], cam)!;
    expect(o.x).toBeGreaterThan(0); expect(o.x).toBeLessThan(400);
    const up = project([0, 3, 0], cam)!;
    expect(up.y).toBeLessThan(o.y);
  });
  it("returns null for points behind the camera", () => {
    expect(project([0, 0, 100], cam)).toBeNull();
  });
  it("finds the floor point under a straight-down beam, and a fallback point for an upward beam", () => {
    expect(floorHit([1, 3, 2], [0, -1, 0])).toEqual([1, 0, 2]);
    const up = floorHit([0, 3, 0], [0, 1, 0]);
    expect(up[1]).toBeGreaterThanOrEqual(0);
  });
});

describe("decodeSlots", () => {
  it("round-trips Patch.set for 8-bit values", () => {
    const p = new Patch();
    p.addFixture({ id: "a", mode: sampleRgbMode, universe: 1, address: 1 });
    p.set("a", "Dimmer", 1); p.set("a", "ColorAdd_G", 0.5);
    const v = decodeSlots(sampleRgbMode, p.slots(1).slice(0, 4));
    expect(v.Dimmer).toBe(1);
    expect(v.ColorAdd_G).toBeCloseTo(0.5, 2);
  });
});

describe("drawStage", () => {
  const cam = defaultCamera(400, 300);
  const beam = (intensity: number): StageFixture => ({ id: "f", position: [0, 3, 0], beam: { direction: [0, -1, 0], color: [1, 0, 0], intensity, panDeg: 0, tiltDeg: 0 } });
  it("draws the grid and a fixture marker, and a beam only when lit", () => {
    const off = recorder(); drawStage(off.ctx, [beam(0)], cam);
    const on = recorder(); drawStage(on.ctx, [beam(1)], cam);
    expect(off.calls).toContain("arc");
    expect(on.calls.filter((c) => c === "arc").length).toBe(off.calls.filter((c) => c === "arc").length + 1);
    expect(on.calls.filter((c) => c === "fill").length).toBeGreaterThan(off.calls.filter((c) => c === "fill").length);
  });
});

describe("stage panel", () => {
  it("is registered by the plugin and collects fixtures from the graph", () => {
    const host = new Registry(); host.use(createLightingPlugin());
    expect(host.panels.has("lighting.stage")).toBe(true);
    expect(stagePanel.id).toBe("lighting.stage");
    const t = makeFixtureNodeType("lighting.fixture.stagetest", sampleRgbMode);
    const slots = Uint8Array.of(255, 255, 0, 0);
    const api = {
      getGraph: () => ({ nodes: [{ id: "n1", type: t.type, pos: [0, 0], params: { x: 2, h: 4, z: -1 } }, { id: "n2", type: "other", pos: [0, 0], params: {} }] }),
      getOutput: (n: string) => (n === "n1" ? slots : undefined),
    } as unknown as PanelApi;
    const f = collectFixtures(api);
    expect(f).toHaveLength(1);
    expect(f[0]!.position).toEqual([2, 4, -1]);
    expect(f[0]!.beam.color).toEqual([1, 0, 0]);
    expect(f[0]!.beam.intensity).toBe(1);
  });
});
