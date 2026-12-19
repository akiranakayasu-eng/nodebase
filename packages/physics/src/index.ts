// @nodebase/physics — the slot for swappable physics engines (Rapier by default, Jolt possible; Akira 12/19).
// Apps and other packages talk ONLY to these interfaces. An engine adapter (physics-rapier, physics-jolt) implements PhysicsEngine and
// registers itself; nothing outside an adapter imports an engine's own API. A world produces the same PoseFrame preflight reads.
import type { BodyDesc, PoseFrame, PartDesc, JointDesc, V3, Pose } from "@nodebase/preflight";
export type { BodyDesc, PoseFrame, V3, Pose };

/** Joint drive: a position-following motor with first-order lag and a torque limit. Used for shape-memory (SMA) joints: heating is fast, cooling is slow. All numbers are ASSUMPTIONS until measured (BMF150 bend / heat). */
export interface JointDrive { stiffness: number; damping: number; maxTorque: number; /** time constant while the target moves up (heating), s */ lagUpS: number; /** while it moves down (cooling), s */ lagDownS: number }
export const defaultSmaDrive: JointDrive = { stiffness: 1, damping: 0.1, maxTorque: 1, lagUpS: 0.4, lagDownS: 1.2 }; // assumption (not measured)

export interface PhysicsPart extends PartDesc { mass: number; friction?: number; /** the joint that carries this part (id), or null for the root */ joint?: string | null; parent?: string | null; /** pose of this part at all joints = 0, relative to the parent (or world for the root) */ rest: Pose }
export interface PhysicsJoint extends JointDesc { /** rotation axis in the parent's frame */ axis: V3; /** where the joint sits in the parent's frame */ anchor: V3; drive: JointDrive }
export interface PhysicsBodyDesc extends Omit<BodyDesc, "parts" | "joints"> { parts: PhysicsPart[]; joints: PhysicsJoint[] }
export interface WorldOptions { gravity?: V3; groundFriction?: number; groundY?: number; /** engine sub-steps per `step()` call (default 4): smaller internal steps keep stiff joints and hard contacts stable */ substeps?: number }
export interface Contact { part: string; force: number; slip: number }

export interface PhysicsWorld {
  /** Advance by dt seconds with the given joint targets (same unit as JointDesc.min/max). */
  step(dt: number, jointTargets: Record<string, number>): void;
  /** Current poses in preflight's format. */
  frame(t: number): PoseFrame;
  contacts(): Contact[];
  dispose(): void;
}
export interface PhysicsEngine { readonly name: string; readonly deterministic: boolean; create(body: PhysicsBodyDesc, opt?: WorldOptions): PhysicsWorld | Promise<PhysicsWorld> }

// ---- registry: the one place an app asks for "the engine" ----------------------------------------------------------------
const engines = new Map<string, PhysicsEngine>(); let current: string | null = null;
export function registerEngine(e: PhysicsEngine, makeDefault = false): () => void { engines.set(e.name, e); if (makeDefault || !current) current = e.name; return () => { engines.delete(e.name); if (current === e.name) current = engines.keys().next().value ?? null; }; }
export const listEngines = (): string[] => [...engines.keys()];
export function useEngine(name: string): void { if (!engines.has(name)) throw new Error(`physics: no engine "${name}" (have: ${listEngines().join(", ") || "none"})`); current = name; }
export function getEngine(name?: string): PhysicsEngine { const n = name ?? current; const e = n ? engines.get(n) : undefined; if (!e) throw new Error("physics: no engine registered"); return e; }

// ---- joint drive model (engine-independent; adapters call it to turn a target into the motor's goal) -------------------
/** One step of the lagged target: the motor chases `target` with time constant lagUp (rising) or lagDown (falling). */
export function driveStep(state: number, target: number, dt: number, d: JointDrive): number {
  const tau = Math.max(1e-6, target >= state ? d.lagUpS : d.lagDownS);
  return state + (target - state) * (1 - Math.exp(-dt / tau));
}
/** Torque the drive asks for, clamped to maxTorque. */
export function driveTorque(angle: number, goal: number, speed: number, d: JointDrive): number {
  const t = d.stiffness * (goal - angle) - d.damping * speed; return Math.max(-d.maxTorque, Math.min(d.maxTorque, t));
}

/** Motion source for preflight: steps the world with a gait/target function and returns the frame at time t (call with increasing t). */
export function physicsMotion(world: PhysicsWorld, targets: (t: number) => Record<string, number>, dt = 1 / 120): (t: number) => PoseFrame {
  let now = 0;
  return (t) => { while (now + dt / 2 < t) { now += dt; world.step(dt, targets(now)); } return world.frame(t); };
}

// ---- minimal built-in engine: kinematic joints + gravity-free ground clamp (for tests, CI and a first look; NOT a physics engine) --
export const kinematicEngine: PhysicsEngine = {
  name: "kinematic", deterministic: true,
  create(body, opt) {
    const state = new Map<string, number>(body.joints.map((j) => [j.id, 0])); const gy = opt?.groundY ?? body.groundY ?? 0;
    const rootPose = (p: PhysicsPart): Pose => p.rest;
    const poses = (): Record<string, Pose> => { const o: Record<string, Pose> = {}; for (const p of body.parts) o[p.id] = rootPose(p); return o; };
    return {
      step(dt, targets) { for (const j of body.joints) { const g = Math.min(j.max, Math.max(j.min, targets[j.id] ?? 0)); state.set(j.id, driveStep(state.get(j.id)!, g, dt, j.drive)); } },
      frame(t) { return { t, jointValues: Object.fromEntries(state), partPoses: poses() }; },
      contacts() { return body.parts.filter((p) => p.foot).map((p) => ({ part: p.id, force: 0, slip: 0 })).filter(() => gy === gy); },
      dispose() { state.clear(); },
    };
  },
};

export * from "./tendon";
