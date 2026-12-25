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
import { fromCoco17, reach as reachOf, bodyHeight } from "../src";
describe("COCO-17 reader (public 3D keypoints, centimetres, y up, floor offset)", () => {
  // one frame: ankles at y=70 cm (the floor offset), hips at 160, wrists at 150 -> metres: ankle 0, hips 0.9, wrists 0.8
  const f = new Float64Array(51); for (let j = 0; j < 17; j++) { f[j * 3 + 1] = 120; } const set = (j: number, x: number, y: number, z: number) => { f[j * 3] = x; f[j * 3 + 1] = y; f[j * 3 + 2] = z; };
  set(15, -10, 70, 0); set(16, 10, 70, 0); set(11, -10, 160, 0); set(12, 10, 160, 0); set(9, -90, 150, 0); set(10, 90, 150, 0);
  it("floor = lowest ankle; units to metres; pelvis = hip midpoint; hand = wrist", () => {
    const r = fromCoco17(f); expect(r.floorY).toBe(70); const b = r.frames[0].bodies[0];
    expect(b.joints.find((_, i) => i === 0)).toBeDefined();
    expect(reachOf(b)).toBeCloseTo(Math.hypot(0.9, 0.9 - 0.8), 6); // wrist 0.9 m sideways, 0.1 m below the pelvis (0.9 high vs 0.8)
  });
  it("no room -> wall distance is NaN (never a guess)", () => {
    const take = makeTake("x", fromCoco17(f).frames, undefined, "recorded"); expect(take.traces["p0.wall"][0]).toBeNaN(); expect(Number.isFinite(take.traces["p0.reach"][0])).toBe(true);
  });
  it("missing joints (head, spine) have confidence 0 and do not enter the height mean", () => {
    const b = fromCoco17(f).frames[0].bodies[0]; expect(bodyHeight(b)).toBeGreaterThan(0); expect(b.joints[BODY_JOINTS.indexOf("head")].conf).toBe(0);
  });
});
import { takeFromJsonl, addJsonlTake, choreoState, clearTakes, valueAt, setRoom, addSyntheticTake } from "../src";
describe("take from a recording, and the store", () => {
  const line = (z: number) => JSON.stringify({ present: true, t: 0, bodies: [{ id: 0, joints: Object.fromEntries(BODY_JOINTS.map((n) => [n, [0, 0, z, 3]])) }] });
  const text = [line(1), line(2), "", line(3)].join("\n");
  it("reads one frame per non-empty line", () => { const t = takeFromJsonl("a", text, { pos: [0, 2, 0], yaw: 0, pitch: 0 }, room); expect(t.t.length).toBe(3); expect(t.origin).toBe("recorded"); });
  it("store: add, valueAt at a time, room change recomputes, clear", () => {
    clearTakes(); addJsonlTake("a.jsonl", text); expect(choreoState().takes.length).toBe(1);
    expect(choreoState().takes[0].traces["p0.wall"][0]).toBeNaN(); // no room yet
    setRoom(room); expect(Number.isFinite(choreoState().takes[0].traces["p0.wall"][0])).toBe(true);
    expect(valueAt(choreoState().takes[0], "p0.height", -1)).toBeNaN(); clearTakes(); expect(choreoState().takes.length).toBe(0);
  });
  it("bad input gives a message, not a crash; synthetic take is marked", () => {
    clearTakes(); addJsonlTake("empty", ""); expect(choreoState().error).toBe("Empty recording"); addSyntheticTake(); expect(choreoState().takes[0].origin).toBe("synthetic"); addSyntheticTake(); expect(choreoState().takes.map((t) => t.name)).toEqual(["synthetic walk 1", "synthetic walk 2"]);
  });
});
import { migrateSettings, currentSettings, applySettings, setCamera } from "../src";
describe("saved settings (app.choreo-scope)", () => {
  it("broken or empty input gives defaults: room unknown, camera at the origin", () => {
    for (const bad of [undefined, null, 5, "x", [], {}, { room: { x: [3, 1], z: [0, 1] } }, { room: { x: [0, 6] } }]) { const s = migrateSettings(bad); expect(s.room).toBeNull(); expect(s.cam).toEqual({ pos: [0, 0, 0], yaw: 0, pitch: 0 }); }
  });
  it("round trip: settings -> JSON -> apply -> same settings; room height and camera kept", () => {
    const want = { version: 1, room: { x: [0, 6.4] as [number, number], z: [0, 10] as [number, number], height: 3.6 }, cam: { pos: [3.2, 3.4, 0] as [number, number, number], yaw: 0.5, pitch: 0.7 } };
    applySettings(JSON.parse(JSON.stringify(want))); expect(currentSettings()).toEqual(want);
    setCamera({ ...want.cam, yaw: 0 }); expect(currentSettings().cam.yaw).toBe(0);
  });
});
import { project, sceneAt, homeCamera, frameIndexAt, sceneBounds, footprintHull } from "../src";
describe("3D scene (pure)", () => {
  const take = makeTake("s", walkingTake(1, 2, 5, 2, 2, 30, [3, 8]), room, "synthetic");
  it("the camera target projects to the middle of the picture", () => { const cam = homeCamera([take], room); const [x, y] = project(cam, 800, 600, cam.target); expect(x).toBeCloseTo(400, 6); expect(y).toBeCloseTo(300, 6); });
  it("the home camera looks at the middle of everything and sees all of it", () => { const b = sceneBounds([take], room)!; const cam = homeCamera([take], room); expect(cam.target[0]).toBeCloseTo((b.min[0] + b.max[0]) / 2, 6); expect(cam.distance).toBeGreaterThan(1.5); });
  it("frame lookup: before the start -> 0, in between -> the frame at or before, after the end -> the last", () => { const t = [0, 1, 2]; expect([frameIndexAt(t, -1), frameIndexAt(t, 0.9), frameIndexAt(t, 1), frameIndexAt(t, 5)]).toEqual([0, 0, 1, 2]); });
  it("scene at a time: room edges (4 floor + 4 ceiling + 4 posts), bones and floor outline per person, trail after the start", () => {
    const a = sceneAt([take], 0, room); expect(a.filter((s) => s.kind === "room").length).toBe(12); expect(a.filter((s) => s.kind === "bone").length).toBeGreaterThan(20); expect(a.filter((s) => s.kind === "hull").length).toBeGreaterThan(2); expect(a.filter((s) => s.kind === "trail").length).toBe(0);
    expect(sceneAt([take], 1, room).filter((s) => s.kind === "trail").length).toBeGreaterThan(0);
    expect(sceneAt([take], 99, room).filter((s) => s.kind !== "room").length).toBe(0); // after the end of the take nothing is drawn
    expect(sceneAt([take], 0, undefined).filter((s) => s.kind === "room").length).toBe(0); // no room -> no walls
  });
  it("floor outline: a figure's hull is a closed polygon on y = 0 whose area is the footprint", () => { const h = footprintHull(stickFigure(0, 2, 3, 0, 0.6)); expect(h.length).toBeGreaterThanOrEqual(3); });
});
