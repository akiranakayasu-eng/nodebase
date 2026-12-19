// @nodebase/physics-rapier — the Rapier 3D adapter of the physics slot (default engine, Akira 12/19). Rapier's own API is used ONLY in this file;
// apps and other packages talk to `PhysicsEngine` / `PhysicsWorld` from @nodebase/physics. A Jolt adapter implements the same interface.
//
// Model: every part is a dynamic rigid body whose frame is parallel to its parent's at rest (`rest.rot` is applied to the part's collider, so the pose
// reported for the part includes it). A joint is a revolute joint about `axis` (given in the parent's frame) at `anchor` (parent frame), with its limits
// from `min`/`max` (radians) and a torque pair (adapter-applied spring-damper, `driveTorque`) chasing the lagged goal of the joint's drive (`driveStep`: fast heating, slow cooling) with
// the drive's stiffness / damping / max torque. Parts collide with the ground only (no self-collision). The ground is a fixed slab at groundY.
// Units: metres, kilograms, seconds, radians. The default gravity is (0, -9.81, 0).
import RAPIER from "@dimforge/rapier3d-compat";
// Collision groups: parts touch only the ground, never each other (coarse shapes of neighbouring parts overlap at the joints; self-collision is out of scope for v0).
const PART_GROUPS = (0x0002 << 16) | 0x0001, GROUND_GROUPS = (0x0001 << 16) | 0xffff;
import { driveStep, driveTorque, registerEngine, type Contact, type JointDrive, type PhysicsBodyDesc, type PhysicsEngine, type PhysicsPart, type PhysicsWorld, type WorldOptions } from "@nodebase/physics";
import type { Pose, PoseFrame, V3 } from "@nodebase/preflight";

type Q = readonly [number, number, number, number];
const qmul = (a: Q, b: Q): Q => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const qinv = (a: Q): Q => [-a[0], -a[1], -a[2], a[3]];
const qrot = (q: Q, v: V3): V3 => { const u = qmul(qmul(q, [v[0], v[1], v[2], 0]), qinv(q)); return [u[0], u[1], u[2]]; };
const ID: Q = [0, 0, 0, 1];

let ready: Promise<void> | null = null;
const init = () => (ready ??= RAPIER.init());

class RapierWorld implements PhysicsWorld {
  private world: RAPIER.World; private bodies = new Map<string, RAPIER.RigidBody>(); private colliders = new Map<string, RAPIER.Collider>(); private colRot = new Map<string, Q>();
  private joints = new Map<string, { j: RAPIER.RevoluteImpulseJoint; parent: string; child: string; axis: V3; goal: number; inertia: number }>(); private ground: RAPIER.Collider; private lastDt = 1 / 120; private substeps: number;
  constructor(private desc: PhysicsBodyDesc, opt: WorldOptions = {}) {
    this.substeps = Math.max(1, Math.round(opt.substeps ?? 4));
    const g = opt.gravity ?? [0, -9.81, 0]; this.world = new RAPIER.World({ x: g[0], y: g[1], z: g[2] });
    const gy = opt.groundY ?? desc.groundY ?? 0, gf = opt.groundFriction ?? 0.8;
    this.ground = this.world.createCollider(RAPIER.ColliderDesc.cuboid(500, 0.5, 500).setTranslation(0, gy - 0.5, 0).setFriction(gf).setCollisionGroups(GROUND_GROUPS));
    // world poses at rest: a child's body frame is parallel to its parent's, shifted by `rest.pos` (in the parent's frame)
    const byId = new Map(desc.parts.map((p) => [p.id, p])); const pos = new Map<string, V3>(); const rootRot: Q = ID;
    const place = (p: PhysicsPart, depth = 0): V3 => {
      const got = pos.get(p.id); if (got) return got; if (depth > desc.parts.length) throw new Error("physics-rapier: parent loop at " + p.id);
      const par = p.parent ? byId.get(p.parent) : undefined; if (p.parent && !par) throw new Error(`physics-rapier: part "${p.id}" names missing parent "${p.parent}"`);
      let w: V3; if (!par) w = p.rest.pos; else { const pp = place(par, depth + 1), r = p.rest.pos; w = [pp[0] + r[0], pp[1] + r[1], pp[2] + r[2]]; }
      pos.set(p.id, w); return w;
    };
    for (const p of desc.parts) {
      const w = place(p); const rb = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(w[0], w[1], w[2]).setRotation({ x: rootRot[0], y: rootRot[1], z: rootRot[2], w: rootRot[3] }).setCanSleep(false));
      const s = p.shape; const cd = s.kind === "sphere" ? RAPIER.ColliderDesc.ball(s.r) : s.kind === "capsule" ? RAPIER.ColliderDesc.capsule(s.h, s.r) : RAPIER.ColliderDesc.cuboid(s.hx, s.hy, s.hz);
      const cr: Q = (p.rest.rot as Q | undefined) ?? ID; this.colRot.set(p.id, cr);
      cd.setRotation({ x: cr[0], y: cr[1], z: cr[2], w: cr[3] }).setMass(Math.max(1e-6, p.mass)).setFriction(p.friction ?? 0.8).setCollisionGroups(PART_GROUPS);
      this.colliders.set(p.id, this.world.createCollider(cd, rb)); this.bodies.set(p.id, rb);
    }
    for (const jd of desc.joints) {
      const child = desc.parts.find((p) => p.joint === jd.id); if (!child || !child.parent) throw new Error(`physics-rapier: joint "${jd.id}" has no child part with a parent`);
      const a = jd.anchor, r = child.rest.pos; // child-local anchor = anchor - rest.pos (frames are parallel)
      const data = RAPIER.JointData.revolute({ x: a[0], y: a[1], z: a[2] }, { x: a[0] - r[0], y: a[1] - r[1], z: a[2] - r[2] }, { x: jd.axis[0], y: jd.axis[1], z: jd.axis[2] });
      const j = this.world.createImpulseJoint(data, this.bodies.get(child.parent)!, this.bodies.get(child.id)!, true) as RAPIER.RevoluteImpulseJoint;
      j.setLimits(jd.min, jd.max);
      this.joints.set(jd.id, { j, parent: child.parent, child: child.id, axis: jd.axis, goal: 0, inertia: this.inertiaAbout(child, jd.anchor) });
    }
  }
  step(dt: number, targets: Record<string, number>): void {
    const n = this.substeps, h = dt / n; this.lastDt = h; this.world.timestep = h;
    for (const jd of this.desc.joints) { const J = this.joints.get(jd.id)!; const t = Math.min(jd.max, Math.max(jd.min, targets[jd.id] ?? 0)); J.goal = driveStep(J.goal, t, dt, jd.drive); }
    // Several small steps per call, and a drive torque that is semi-implicit (see `drive`): a stiff joint on a light part stays stable instead of blowing up.
    for (let k = 0; k < n; k++) { for (const jd of this.desc.joints) this.drive(jd.id, jd.drive, h); this.world.step(); }
  }
  /** The part's inertia about the joint anchor (the largest principal moment plus m r²), used to make the drive torque semi-implicit. */
  private inertiaAbout(part: PhysicsPart, anchor: V3): number {
    const b = this.bodies.get(part.id)!, pi = b.principalInertia(), r = Math.hypot(part.rest.pos[0] - anchor[0], part.rest.pos[1] - anchor[1], part.rest.pos[2] - anchor[2]);
    return Math.max(1e-9, Math.max(pi.x, pi.y, pi.z) + b.mass() * r * r);
  }
  /** The joint's motor: a spring-damper torque toward the lagged goal (driveTorque), applied as an equal and opposite pair about the joint axis. (Applied by the adapter, not by Rapier's motor, so stiffness N·m/rad, damping N·m·s/rad and maxTorque N·m keep their meaning.) */
  private drive(id: string, d: JointDrive, dt: number): void {
    const J = this.joints.get(id)!, p = this.bodies.get(J.parent)!, c = this.bodies.get(J.child)!, qp = p.rotation(), ax = qrot([qp.x, qp.y, qp.z, qp.w], J.axis);
    const wp = p.angvel(), wc = c.angvel(), speed = ax[0] * (wc.x - wp.x) + ax[1] * (wc.y - wp.y) + ax[2] * (wc.z - wp.z);
    // Semi-implicit: the spring-damper torque is divided by 1 + h·D/I + h²·K/I, so a large stiffness cannot overshoot within one sub-step (it tends to the exact fixed point instead of exploding); then the torque limit.
    const raw = d.stiffness * (J.goal - this.angle(id)) - d.damping * speed, tq = Math.max(-d.maxTorque, Math.min(d.maxTorque, raw / (1 + (dt * d.damping + dt * dt * d.stiffness) / J.inertia))), k = tq * dt;
    c.applyTorqueImpulse({ x: ax[0] * k, y: ax[1] * k, z: ax[2] * k }, true); p.applyTorqueImpulse({ x: -ax[0] * k, y: -ax[1] * k, z: -ax[2] * k }, true);
  }
  private angle(id: string): number { const J = this.joints.get(id)!; const q1 = this.bodies.get(J.parent)!.rotation(), q2 = this.bodies.get(J.child)!.rotation(); const rel = qmul(qinv([q1.x, q1.y, q1.z, q1.w]), [q2.x, q2.y, q2.z, q2.w]); const s = rel[0] * J.axis[0] + rel[1] * J.axis[1] + rel[2] * J.axis[2]; return 2 * Math.atan2(s, rel[3]); }
  frame(t: number): PoseFrame {
    const partPoses: Record<string, Pose> = {};
    for (const p of this.desc.parts) { const b = this.bodies.get(p.id)!, tr = b.translation(), r = b.rotation(), q = qmul([r.x, r.y, r.z, r.w], this.colRot.get(p.id)!); partPoses[p.id] = { pos: [tr.x, tr.y, tr.z], rot: q }; }
    const jointValues: Record<string, number> = {}; for (const j of this.desc.joints) jointValues[j.id] = this.angle(j.id);
    return { t, jointValues, partPoses };
  }
  contacts(): Contact[] {
    const out: Contact[] = [];
    for (const p of this.desc.parts) {
      if (!p.foot) continue; let impulse = 0; const col = this.colliders.get(p.id)!;
      this.world.contactPair(col, this.ground, (m) => { for (let i = 0; i < m.numSolverContacts(); i++) impulse += m.contactImpulse(i); });
      const force = impulse / this.lastDt, v = this.bodies.get(p.id)!.linvel();
      out.push({ part: p.id, force, slip: force > 0 ? Math.hypot(v.x, v.z) : 0 });
    }
    return out;
  }
  dispose(): void { this.world.free(); this.bodies.clear(); this.colliders.clear(); this.joints.clear(); }
}

/** The Rapier engine (initialises Rapier's WebAssembly once). `deterministic`: the same inputs give the same frames on the same Rapier build. */
export async function rapierEngine(): Promise<PhysicsEngine> {
  await init();
  return { name: "rapier", deterministic: true, create: (body, opt) => new RapierWorld(body, opt) };
}
/** Register Rapier in the slot (as the default engine unless `makeDefault` is false). Call once at start-up; returns the unregister function. */
export async function registerRapier(makeDefault = true): Promise<() => void> { return registerEngine(await rapierEngine(), makeDefault); }
