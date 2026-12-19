import { describe, it, expect } from "vitest";
import { registerEngine, listEngines, getEngine, useEngine, driveStep, driveTorque, physicsMotion, kinematicEngine, defaultSmaDrive, type PhysicsBodyDesc, type PhysicsEngine } from "../src/index";
import { runPreflight } from "@nodebase/preflight";

const body: PhysicsBodyDesc = {
  joints: [{ id: "j", min: 0, max: 1, axis: [0, 0, 1], anchor: [0, 0, 0], drive: { ...defaultSmaDrive, lagUpS: 0.2, lagDownS: 1 } }],
  parts: [{ id: "foot", shape: { kind: "sphere", r: 1 }, foot: true, mass: 1, rest: { pos: [0, 1, 0] } }],
};

describe("engine slot", () => {
  it("registers engines, switches by name, and refuses an unknown one", () => {
    const off1 = registerEngine(kinematicEngine, true);
    const other: PhysicsEngine = { name: "other", deterministic: false, create: () => { throw new Error("n/a"); } };
    const off2 = registerEngine(other);
    expect(listEngines().sort()).toEqual(["kinematic", "other"]); expect(getEngine().name).toBe("kinematic");
    useEngine("other"); expect(getEngine().name).toBe("other"); expect(() => useEngine("rapier")).toThrow(/no engine/);
    off2(); off1(); expect(() => getEngine()).toThrow();
  });
});
describe("joint drive", () => {
  it("heats faster than it cools, and the torque is clamped", () => {
    const d = { ...defaultSmaDrive, lagUpS: 0.2, lagDownS: 1 };
    const up = driveStep(0, 1, 0.1, d), down = 1 - driveStep(1, 0, 0.1, d); expect(up).toBeGreaterThan(down);
    expect(driveTorque(0, 100, 0, { ...d, maxTorque: 2 })).toBe(2); expect(driveTorque(0, -100, 0, { ...d, maxTorque: 2 })).toBe(-2);
  });
});
describe("preflight + physics", () => {
  it("the kinematic engine feeds runPreflight; a lagged joint reaches its target slowly and never past the limit", () => {
    const w = kinematicEngine.create(body) as ReturnType<typeof kinematicEngine.create> & { frame(t: number): ReturnType<ReturnType<typeof physicsMotion>> };
    const motion = physicsMotion(w as never, () => ({ j: 5 })); // asks beyond max: the engine clamps to 1
    const r = runPreflight({ body: { joints: body.joints, parts: body.parts, groundY: 0 }, motion, duration: 3, dt: 0.1 });
    const last = r.findings; expect(last.some((f) => f.checkId === "joint-limit")).toBe(false);
    const m2 = physicsMotion(kinematicEngine.create(body) as never, () => ({ j: 5 })); const f1 = m2(0.1).jointValues.j, f2 = m2(3).jointValues.j; expect(f1).toBeLessThan(f2); expect(f2).toBeLessThanOrEqual(1); expect(f2).toBeGreaterThan(0.95);
  });
});
