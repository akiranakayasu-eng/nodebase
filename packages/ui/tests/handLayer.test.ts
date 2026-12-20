import { describe, it, expect } from "vitest";
import { createHandSource } from "../src/senseHand";
import { handFeatures } from "../../analysis/src";
import { handPoses, drawHandLayer, handLayer, type Ctx2DLike } from "../src/handLayer";

const lm = (dx: number) => Array.from({ length: 21 }, (_, i) => ({ x: 0.5 + dx + i * 0.01, y: 0.6, z: 0 }));
const world = (dx: number) => Array.from({ length: 21 }, (_, i) => ({ x: dx + i * 0.01, y: i * 0.02, z: -i * 0.005 }));
const two = () => { const s = createHandSource(() => 0); s.setAll([{ f: handFeatures(lm(-0.2)), world: world(0), image: lm(-0.2), side: "left" }, { f: handFeatures(lm(0.2)), world: world(0), image: lm(0.2), side: "right" }]); return s; };

describe("virtual hand layer", () => {
  it("turns every hand in view into a 21-point skeleton with its own colour, placed by the app", () => {
    const s = two(), poses = handPoses({ place: (h) => ({ origin: [h.side === "left" ? -1 : 1, 0.5, 0], scale: 2 }) }, s.hands());
    expect(poses.length).toBe(2); expect(poses[0].joints.length).toBe(21); expect(poses[0].bones.length).toBeGreaterThan(15); expect(poses[0].color).not.toBe(poses[1].color);
    expect(poses[0].joints[0]).toEqual([-1, 0.5, 0]); expect(poses[1].joints[0]).toEqual([1, 0.5, 0]);
    // the wrist is the origin; point 1 is 0.01 m to the side (mirrored → −x), 0.02 m "down" in the picture (→ up in space), scaled by 2
    expect(poses[0].joints[1][0]).toBeCloseTo(-1 - 0.02, 6); expect(poses[0].joints[1][1]).toBeCloseTo(0.5 - 0.04, 6);
    const un = handPoses({ place: () => ({ origin: [0, 0, 0], mirror: false }) }, s.hands()); expect(un[0].joints[1][0]).toBeCloseTo(0.01, 6);
  });
  it("draws nothing while off, draws bones and dots through the app's projection while on, and tells subscribers when it is switched", () => {
    const calls: string[] = []; const g: Ctx2DLike = { beginPath() {}, moveTo() { calls.push("m"); }, lineTo() { calls.push("l"); }, stroke() {}, arc() { calls.push("a"); }, fill() {}, lineWidth: 1, strokeStyle: "", fillStyle: "", globalAlpha: 1 };
    const s = two(), proj = (p: [number, number, number]) => ({ x: p[0] * 100, y: p[1] * 100 });
    handLayer.setOn(false); drawHandLayer(g, proj, {}, handPoses({}, s.hands())); expect(calls.length).toBe(0);
    let n = 0; const off = handLayer.subscribe(() => n++); handLayer.setOn(true); expect(n).toBe(1);
    drawHandLayer(g, proj, {}, handPoses({}, s.hands())); expect(calls.filter((c) => c === "l").length).toBe(2 * 21); expect(calls.filter((c) => c === "a").length).toBe(2 * 21);
    calls.length = 0; drawHandLayer(g, () => null, {}, handPoses({}, s.hands())); expect(calls.length).toBe(0); // out of view → nothing
    handLayer.toggle(); expect(handLayer.on()).toBe(false); off();
  });
});
