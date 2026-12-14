import { describe, it, expect } from "vitest";
import { beamState } from "../src/index";
import type { GdtfMode } from "../../gdtf/src/types";

const fn = (attribute: string, from?: number, to?: number) => ({ name: attribute, attribute, dmxFrom: 0, dmxTo: 255, default: 0, physicalFrom: from, physicalTo: to });
const ch = (attribute: string, offsets: number[], from?: number, to?: number) => ({
  offsets, bits: (offsets.length * 8) as 8 | 16, geometry: "B", attribute, functions: [fn(attribute, from, to)],
});
const mode: GdtfMode = {
  name: "m", geometry: "B",
  channels: [ch("Pan", [1, 2], -270, 270), ch("Tilt", [3, 4], -135, 135), ch("Dimmer", [5]), ch("ColorAdd_R", [6]), ch("ColorAdd_G", [7]), ch("ColorAdd_B", [8])],
};
const near = (a: number[], b: number[]) => a.forEach((x, i) => expect(x).toBeCloseTo(b[i]!, 6));

describe("beamState", () => {
  it("points straight down at the centre of pan and tilt", () => {
    const s = beamState(mode, { Pan: 0.5, Tilt: 0.5 });
    near(s.direction, [0, -1, 0]);
    expect(s.panDeg).toBeCloseTo(0);
  });
  it("tilts toward +z with pan 0 and toward +x with pan 90", () => {
    near(beamState(mode, { Pan: 0.5, Tilt: 1 }).direction, [0, -Math.cos(Math.PI * 0.75), Math.sin(Math.PI * 0.75)]);
    const s = beamState(mode, { Pan: 0.5 + 90 / 540, Tilt: 0.5 + 90 / 270 });
    near(s.direction, [1, 0, 0]);
  });
  it("returns unit vectors", () => {
    const d = beamState(mode, { Pan: 0.13, Tilt: 0.77 }).direction;
    expect(Math.hypot(...d)).toBeCloseTo(1);
  });
  it("reads dimmer and colour, clamped", () => {
    const s = beamState(mode, { Dimmer: 2, ColorAdd_R: 1, ColorAdd_G: -1, ColorAdd_B: 0.5 });
    expect(s.intensity).toBe(1);
    expect(s.color).toEqual([1, 0, 0.5]);
  });
  it("falls back to white and full intensity when the mode has no such channels", () => {
    const s = beamState({ name: "x", geometry: "B", channels: [] }, {});
    expect(s.color).toEqual([1, 1, 1]);
    expect(s.intensity).toBe(1);
  });
});
