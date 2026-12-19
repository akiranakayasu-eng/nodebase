import { describe, expect, it } from "vitest";
import { defaultSmaDrive, getEngine, listEngines, type PhysicsBodyDesc } from "@nodebase/physics";
import { rapierEngine, registerRapier } from "../src";

const drive = { ...defaultSmaDrive, stiffness: 0.5, damping: 0.02, maxTorque: 5, lagUpS: 0.05, lagDownS: 0.05 };
// a body (box) with one leg (capsule) hanging from a hinge about X; the leg has a foot
const body = (): PhysicsBodyDesc => ({
  groundY: 0,
  parts: [
    { id: "body", shape: { kind: "box", hx: 0.1, hy: 0.05, hz: 0.1 }, mass: 1, rest: { pos: [0, 0.5, 0] } },
    { id: "leg", shape: { kind: "capsule", r: 0.02, h: 0.15 }, mass: 0.2, foot: true, joint: "hip", parent: "body", rest: { pos: [0, -0.2, 0] } },
  ],
  joints: [{ id: "hip", min: -1, max: 1, axis: [1, 0, 0], anchor: [0, -0.05, 0], drive }],
});

describe("physics-rapier", () => {
  it("registers as the default engine and can be looked up through the slot", async () => {
    const off = await registerRapier(true); expect(listEngines()).toContain("rapier"); expect(getEngine().name).toBe("rapier"); expect(getEngine().deterministic).toBe(true); off();
  });
  it("a body falls onto the ground and rests on it; the foot carries the weight", async () => {
    const w = await (await rapierEngine()).create(body()); let f = w.frame(0);
    for (let i = 0; i < 600; i++) w.step(1 / 120, {});
    f = w.frame(5); const y = f.partPoses.leg.pos[1];
    expect(y).toBeGreaterThan(0.1); expect(y).toBeLessThan(0.4); // the leg's centre is near its half length + radius above the ground
    const c = w.contacts()[0]; expect(c.part).toBe("leg"); expect(c.force).toBeGreaterThan(0);
    w.dispose();
  });
  it("the joint motor reaches its target within the limits and reports the angle", async () => {
    const d = body(); d.parts[0].mass = 100; // heavy body: the leg swings about a nearly fixed hinge
    const w = await (await rapierEngine()).create(d, { gravity: [0, 0, 0] });
    for (let i = 0; i < 480; i++) w.step(1 / 120, { hip: 0.5 });
    expect(Math.abs(w.frame(4).jointValues.hip - 0.5)).toBeLessThan(0.08);
    for (let i = 0; i < 480; i++) w.step(1 / 120, { hip: 5 }); // beyond the limit: clamped to max (1 rad)
    expect(w.frame(8).jointValues.hip).toBeLessThanOrEqual(1.05); w.dispose();
  });
  it("is repeatable: the same inputs give the same frames", async () => {
    const run = async () => { const w = await (await rapierEngine()).create(body()); for (let i = 0; i < 240; i++) w.step(1 / 120, { hip: Math.sin(i / 20) * 0.4 }); const f = w.frame(2); w.dispose(); return JSON.stringify(f); };
    expect(await run()).toBe(await run());
  });
  it("a very stiff joint on a light part stays stable (sub-steps and a semi-implicit drive) and reaches its target", async () => {
    const d = body(); d.parts[0].mass = 100; d.parts[1].mass = 0.01; d.joints[0].drive = { ...drive, stiffness: 50, damping: 0.05, maxTorque: 100 };
    const w = await (await rapierEngine()).create(d, { gravity: [0, 0, 0] }); let worst = 0;
    for (let i = 0; i < 600; i++) { w.step(1 / 120, { hip: 0.5 }); const a = w.frame(i / 120).jointValues.hip; worst = Math.max(worst, Math.abs(a)); expect(Number.isFinite(a)).toBe(true); }
    expect(worst).toBeLessThan(1.05); expect(Math.abs(w.frame(5).jointValues.hip - 0.5)).toBeLessThan(0.1); w.dispose();
  });
});
