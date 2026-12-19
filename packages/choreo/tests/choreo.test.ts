import { describe, it, expect } from "vitest";
import { makeTake, toCsv, oscFloat, oscFrame, toVenue, walkingTake, stickFigure, wallDistance, footprint, partnerDistance, reach, FEATURES } from "../src";
import { BODY_JOINTS, parseBodyFrame } from "../../analysis/src";

const room = { x: [0, 6] as [number, number], z: [0, 10] as [number, number], height: 3.6 };
describe("space-relation features, checked against hand-computed answers", () => {
  it("wall: pelvis at (2, 3) in a 6 x 10 room -> 2 m", () => { expect(wallDistance(stickFigure(0, 2, 3), room)).toBeCloseTo(2, 6); });
  it("wall: near the far wall z=9.5 -> 0.5 m", () => { expect(wallDistance(stickFigure(0, 3, 9.5), room)).toBeCloseTo(0.5, 6); });
  it("partner: pelvises 3-4-5 apart -> 5 m, and NaN when alone", () => {
    expect(partnerDistance(stickFigure(0, 0, 0), [stickFigure(1, 3, 4)])).toBeCloseTo(5, 6);
    expect(partnerDistance(stickFigure(0, 0, 0), [])).toBeNaN();
  });
  it("footprint: hands spread 0.6 (x = +-0.8), feet z 0..0.1, nose z 0.1 -> a thin hull, larger when arms spread", () => {
    const a = footprint(stickFigure(0, 2, 3, 0, 0.2)), b = footprint(stickFigure(0, 2, 3, 0, 1.0)); expect(b).toBeGreaterThan(a);
    expect(footprint(stickFigure(0, 2, 3, 0, 0.6))).toBeCloseTo(0.5 * (1.6 * 0.1) + 0, 1); // exact value checked loosely: rectangle-ish 1.6 wide, 0.1 deep
  });
  it("reach: hands at hip height 0.8 m sideways -> 0.8 m; overhead -> sqrt(0.8² + 1²)", () => {
    expect(reach(stickFigure(0, 2, 3, 0, 0.6))).toBeCloseTo(0.8, 6);
    expect(reach(stickFigure(0, 2, 3, 1, 0.6))).toBeCloseTo(Math.hypot(0.8, 1), 6);
  });
});
describe("camera frame -> venue frame", () => {
  const bridge = { present: true, bodies: [{ id: 0, joints: Object.fromEntries(BODY_JOINTS.map((n) => [n, [0, 0, 2, 3]])) }] };
  it("a joint 2 m straight ahead of a level camera at (3, 2, 0) facing +z is at (3, 2, 2)", () => {
    const v = toVenue(parseBodyFrame(bridge), { pos: [3, 2, 0], yaw: 0, pitch: 0 }); expect(v.bodies[0].joints[0]).toMatchObject({ x: 3, y: 2, z: 2 });
  });
  it("camera y is DOWN: 0.5 m below the lens axis is 0.5 m lower in the venue", () => {
    const b = { ...bridge, bodies: [{ id: 0, joints: Object.fromEntries(BODY_JOINTS.map((n) => [n, [0, 0.5, 2, 3]])) }] };
    expect(toVenue(parseBodyFrame(b), { pos: [0, 2, 0], yaw: 0, pitch: 0 }).bodies[0].joints[0].y).toBeCloseTo(1.5, 6);
  });
  it("a camera pitched 90° down looks at the floor: a point 2 m 'away' is 2 m below the camera", () => {
    const v = toVenue(parseBodyFrame(bridge), { pos: [0, 2.5, 0], yaw: 0, pitch: Math.PI / 2 }); expect(v.bodies[0].joints[0].y).toBeCloseTo(0.5, 6);
  });
});
describe("a take, CSV and OSC", () => {
  const frames = walkingTake(1, 2, 5, 2, 2, 30, [3, 8]); const take = makeTake("synthetic walk", frames, room, "synthetic");
  it("has one column per person and feature, one row per frame", () => {
    expect(take.t.length).toBe(61); expect(Object.keys(take.traces).length).toBe(2 * FEATURES.length); expect(take.traces["p0.wall"].length).toBe(61);
    expect(take.traces["p0.partner"][0]).toBeCloseTo(Math.hypot(2, 6), 6);
    expect(take.traces["p1.wall"][0]).toBeCloseTo(2, 6); // partner at (3,8): z distance to z=10 is 2, x 3
  });
  it("CSV: header + rows, numbers rounded, no stray commas", () => {
    const lines = toCsv(take).trim().split("\n"); expect(lines.length).toBe(62); expect(lines[0].startsWith("t,p0.footprint")).toBe(true); expect(new Set(lines.map((l) => l.split(",").length)).size).toBe(1);
  });
  it("OSC float message is 4-byte aligned and big-endian", () => {
    const m = oscFloat("/a", 1.5); expect(m.length % 4).toBe(0); expect(new TextDecoder().decode(m.slice(0, 2))).toBe("/a"); expect(new DataView(m.buffer).getFloat32(m.length - 4, false)).toBe(1.5);
    expect(oscFrame(take, 0).length).toBe(Object.keys(take.traces).filter((k) => Number.isFinite(take.traces[k][0])).length);
  });
});
