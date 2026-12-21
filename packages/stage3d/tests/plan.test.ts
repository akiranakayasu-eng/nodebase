import { describe, expect, it } from "vitest";
import { planDisplay, exposureForEv, floorPeakLux, type Stage3DScene } from "../src/plan";
import { exposeLux } from "@nodebase/photometry";

const scene: Stage3DScene = { room: { width: 6, depth: 8, height: 3.5 }, lights: [{ id: "a", position: [0, 4, 0], direction: [0, -1, 0], beamDeg: 30, candela: 16000 }] };
describe("stage3d plan", () => {
  it("floor peak is I/d² straight below", () => { expect(floorPeakLux(scene, { a: { intensity: 1, color: [1, 1, 1] } })).toBeCloseTo(1000, 0); expect(floorPeakLux(scene, {})).toBe(0); });
  it("physical keeps the camera EV; readable follows the light", () => {
    expect(planDisplay(scene, {}, { mode: "physical", ev: 9 }).ev).toBe(9);
    const hi = planDisplay(scene, { a: { intensity: 1, color: [1, 1, 1] } }, { mode: "readable" }).ev, lo = planDisplay(scene, { a: { intensity: 0.1, color: [1, 1, 1] } }, { mode: "readable" }).ev;
    expect(hi - lo).toBeCloseTo(Math.log2(10), 1);
  });
  it("exposure matches the photometry calibration (18 % card at 2.5·2^EV lux reads 0.18, three outputs ρE/π)", () => {
    const ev = 8, lux = 2.5 * 2 ** ev; expect(((0.18 * lux) / Math.PI) * exposureForEv(ev)).toBeCloseTo(exposeLux(lux, 0.18, ev), 6);
  });
});
