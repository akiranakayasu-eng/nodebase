import { describe, it, expect } from "vitest";
import { registerRig, getRig, rigDirection, rigStageLights, validateRig, rigFrames, publishRig, rigLooks, rigNodeType, universeFrames, type RigFixtureDef } from "../src/index";

const spot = (id: string, x: number, z: number, address: number): RigFixtureDef => ({ id, position: [x, 2.5, z], aim: [0, 0, 0], beamDeg: 20, universe: 2, address, channels: { dimmer: 1, r: 2, g: 3, b: 4 } });
const four = [spot("a", -1, -1, 1), spot("b", 1, -1, 5), spot("c", 1, 1, 9), spot("d", -1, 1, 13)];

describe("rig", () => {
  it("the 3D lights and the output come from the same definition", () => {
    const lights = rigStageLights(four); expect(lights.length).toBe(4);
    const d = rigDirection(four[0]); expect(Math.hypot(...d)).toBeCloseTo(1); expect(d[1]).toBeLessThan(0); expect(d[0]).toBeGreaterThan(0); // from (-1,2.5,-1) towards the origin
    expect(lights[0].beamDeg).toBe(20);
  });
  it("frames: dimmer slot gets intensity, colour on r/g/b; fixtures sit at their own addresses", () => {
    const f = rigFrames(four, { a: { intensity: 0.5, color: [1, 0, 0.5] }, c: { intensity: 1, color: [0, 1, 0] } }).get(2)!;
    expect([...f.slice(0, 4)]).toEqual([128, 255, 0, 128]); expect([...f.slice(8, 12)]).toEqual([255, 0, 255, 0]); expect([...f.slice(4, 8)]).toEqual([0, 0, 0, 0]);
  });
  it("without a dimmer channel the colour is scaled by intensity", () => {
    const d: RigFixtureDef = { id: "x", position: [0, 1, 0], universe: 1, address: 1, channels: { r: 1, g: 2, b: 3 } };
    expect([...rigFrames([d], { x: { intensity: 0.5, color: [1, 1, 1] } }).get(1)!.slice(0, 3)]).toEqual([128, 128, 128]);
  });
  it("validation: out of range and overlapping patches are reported and skipped", () => {
    const bad = [spot("a", 0, 0, 510), spot("b", 0, 0, 1), spot("c", 0, 0, 3)];
    const errs = validateRig(bad); expect(errs.some((e) => e.startsWith("a:"))).toBe(true); expect(errs.some((e) => e.startsWith("c:") && e.includes("overlaps"))).toBe(true);
    const f = rigFrames(bad, { b: { intensity: 1, color: [1, 1, 1] }, a: { intensity: 1, color: [1, 1, 1] } }).get(2)!; expect(f[0]).toBe(255); expect(f[509]).toBe(0);
  });
  it("nothing is sent unless send is true (dry run by default)", () => {
    universeFrames.clear(); publishRig(four, { a: { intensity: 1, color: [1, 1, 1] } }); expect(universeFrames.size).toBe(0);
    publishRig(four, { a: { intensity: 1, color: [1, 1, 1] } }, true); expect(universeFrames.get(2)![0]).toBe(255);
  });
  it("the node: element i of each input is fixture i; params decide the rig and sending", () => {
    universeFrames.clear(); registerRig("t", four); expect(getRig("t")!.length).toBe(4);
    const looks = rigLooks(four, { dimmer: new Float32Array([0, 1, 0.5, 0]), r: 1 }); expect(looks.b.intensity).toBe(1); expect(looks.c.intensity).toBe(0.5); expect(looks.a.color[0]).toBe(1);
    const out: Record<string, unknown> = {}; const st: Record<string, unknown> = {};
    rigNodeType.evaluate({ inputs: { dimmer: new Float32Array([0, 1, 0, 0]) }, outputs: out, state: st, params: { rig: "t", send: false }, time: 0, dt: 1, rng: () => 0.5 } as never);
    expect((out.slots as Uint8Array)[4]).toBe(255); expect(universeFrames.size).toBe(0); expect(st.errors).toEqual([]);
    rigNodeType.evaluate({ inputs: { dimmer: new Float32Array([0, 1, 0, 0]) }, outputs: out, state: st, params: { rig: "t", send: true }, time: 0, dt: 1, rng: () => 0.5 } as never);
    expect(universeFrames.get(2)![4]).toBe(255);
  });
});
