// Feature nodes for the body input (depth / skeleton): numbers and events made from the joints. Reads the store of ./senseBody; one tracker per node instance.
// A feature updates once per new frame of the stream (not per engine tick), with the time since the previous frame, so it is the same at any engine rate.
import { SpeedTracker, WindowMean, ZoneTracker, StillDetector, clamp, distance, jointOf, BODY_JOINTS, JOINT_COUNT, type BodyFrame, type P3 } from "../../analysis/src";
import type { EvalCtx, NodeTypeDef, Plugin, PortDef } from "../../core/src";
import { bodyState } from "./senseBody";

const bundle = (name: string, def?: unknown): PortDef => ({ name, type: "bundle", default: def });
const num = (v: unknown, d: number) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
const cat = "Input/Body features";
/** Is there a new frame since this node last looked, and how many seconds passed (engine time, summed over the ticks in between)? */
function tick(c: EvalCtx): { fresh: boolean; dt: number; f: BodyFrame } {
  const s = bodyState(); const st = c.state as { frames?: number; acc?: number }; st.acc = (st.acc ?? 0) + Math.max(0, c.dt);
  const fresh = st.frames !== s.frames; if (!fresh) return { fresh: false, dt: 0, f: s.frame };
  const dt = st.acc; st.frames = s.frames; st.acc = 0; return { fresh: true, dt, f: s.frame };
}
const keep = <T>(c: EvalCtx, key: string, make: () => T): T => ((c.state[key] as T | undefined) ?? ((c.state[key] = make()) as T));
/** A joint's position if it is confident, else null. joint -1 = the centre of the person. */
function pointOf(f: BodyFrame, joint: number, body: number): P3 | null {
  if (!f.present) return null; if (joint < 0) return f.center;
  const [x, y, z, q] = jointOf(f, body, joint); return q > 0.3 ? [x, y, z] : null;
}
const jointParams = [{ name: "joint", default: -1, min: -1, max: JOINT_COUNT - 1, primary: true }, { name: "body", default: 0, min: 0, max: 7 }];
const jointHelp = `joint -1 = the centre of the person, or 0..${JOINT_COUNT - 1}: ${BODY_JOINTS.map((n, i) => `${i} ${n}`).join(", ")}.`;
const f1 = (v: number) => Float32Array.of(v);
const hold = (c: EvalCtx, k: string, v: number) => { c.outputs[k] = f1(v); };

export const bodyFeatureNodeTypes: NodeTypeDef[] = [
  { type: "feature.speed", category: cat, timeDependent: true, params: [...jointParams, { name: "max", default: 2, min: 0.01, unit: "m/s" }], inputs: () => [], outputs: () => [bundle("speed"), bundle("norm")],
    help: { summary: `How fast a joint moves (m/s) and that divided by \`max\` (0..1). ${jointHelp}`, ports: { speed: "m/s", norm: "0..1 (speed / max)" } },
    evaluate(c) { const t = keep(c, "t", () => new SpeedTracker()); const { fresh, dt, f } = tick(c); let v = (c.state.v as number | undefined) ?? 0; if (fresh) v = t.step(pointOf(f, num(c.params.joint, -1), num(c.params.body, 0)), dt); c.state.v = v; hold(c, "speed", v); hold(c, "norm", clamp(v / Math.max(0.01, num(c.params.max, 2)), 0, 1)); } },
  { type: "feature.height", category: cat, params: [...jointParams, { name: "floor", default: 1.5, unit: "m" }, { name: "max", default: 2, min: 0.1, unit: "m" }], inputs: () => [], outputs: () => [bundle("height"), bundle("norm")],
    help: { summary: `Height of a joint above the floor (m). The sensor's y points DOWN and its height is unknown, so set \`floor\` = how high the sensor is above the floor. norm = height / max. ${jointHelp}`, ports: { height: "metres above the floor", norm: "0..1" } },
    evaluate(c) { const f = bodyState().frame; const p = pointOf(f, num(c.params.joint, 26), num(c.params.body, 0)); const h = p ? num(c.params.floor, 1.5) - p[1] : 0; hold(c, "height", h); hold(c, "norm", clamp(h / Math.max(0.1, num(c.params.max, 2)), 0, 1)); } },
  { type: "feature.spread", category: cat, params: [{ name: "body", default: 0, min: 0, max: 7 }, { name: "max", default: 1.8, min: 0.1, unit: "m" }], inputs: () => [], outputs: () => [bundle("hands"), bundle("norm"), bundle("width")],
    help: { summary: "How wide the person is: the distance between the two hands (m), that divided by `max` (0..1), and the width of the foreground box (m).", ports: { hands: "m between the hands", norm: "0..1", width: "m" } },
    evaluate(c) { const f = bodyState().frame; const l = pointOf(f, BODY_JOINTS.indexOf("hand_l"), num(c.params.body, 0)), r = pointOf(f, BODY_JOINTS.indexOf("hand_r"), num(c.params.body, 0)); const d = l && r ? distance(l, r) : 0; hold(c, "hands", d); hold(c, "norm", clamp(d / Math.max(0.1, num(c.params.max, 1.8)), 0, 1)); hold(c, "width", f.present ? f.size[0] : 0); } },
  { type: "feature.zone", category: cat, timeDependent: true, params: [{ name: "x0", default: -1, unit: "m", primary: true }, { name: "z0", default: 1, unit: "m", primary: true }, { name: "x1", default: 1, unit: "m" }, { name: "z1", default: 3, unit: "m" }, ...jointParams.map((p) => (p.name === "joint" ? { ...p, primary: false } : p))],
    inputs: () => [], outputs: () => [bundle("inside"), bundle("enter"), bundle("exit"), bundle("dwell")],
    help: { summary: `A rectangle on the floor (x right, z away from the sensor, metres). inside = 0/1, enter / exit = 1 for one tick, dwell = seconds spent inside. ${jointHelp}`, ports: { inside: "0/1", enter: "pulse", exit: "pulse", dwell: "seconds" } },
    evaluate(c) { const z = keep(c, "z", () => new ZoneTracker()); const { fresh, dt, f } = tick(c); const st = c.state as { r?: { inside: boolean; enter: boolean; exit: boolean; dwell: number } }; let enter = false, exit = false;
      if (fresh) { st.r = z.step(pointOf(f, num(c.params.joint, -1), num(c.params.body, 0)), dt, { x0: num(c.params.x0, -1), z0: num(c.params.z0, 1), x1: num(c.params.x1, 1), z1: num(c.params.z1, 3) }); enter = st.r.enter; exit = st.r.exit; }
      const r = st.r ?? { inside: false, dwell: 0 }; hold(c, "inside", r.inside ? 1 : 0); hold(c, "enter", enter ? 1 : 0); hold(c, "exit", exit ? 1 : 0); hold(c, "dwell", r.dwell); } },
  { type: "feature.energy", category: cat, timeDependent: true, params: [{ name: "window", default: 2, min: 0.1, max: 30, unit: "s", primary: true }, { name: "max", default: 1, min: 0.01, unit: "m/s" }, { name: "stillBelow", default: 0.05, min: 0, unit: "m/s" }, { name: "stillFor", default: 1.5, min: 0, unit: "s" }, { name: "body", default: 0, min: 0, max: 7 }],
    inputs: () => [], outputs: () => [bundle("energy"), bundle("norm"), bundle("still")],
    help: { summary: "How much the whole body moved over the last `window` seconds: the mean speed of all joints (m/s), that divided by `max` (0..1). still = 1 when it stayed below `stillBelow` for `stillFor` seconds (a held pose).", ports: { energy: "mean joint speed, m/s", norm: "0..1", still: "0/1" } },
    evaluate(c) { const trk = keep(c, "tr", () => Array.from({ length: JOINT_COUNT }, () => new SpeedTracker())); const w = keep(c, "w", () => new WindowMean()); const sd = keep(c, "sd", () => new StillDetector()); const { fresh, dt, f } = tick(c); const st = c.state as { e?: number; still?: boolean };
      if (fresh) { let sum = 0, n = 0; for (let k = 0; k < JOINT_COUNT; k++) { const v = trk[k].step(pointOf(f, k, num(c.params.body, 0)), dt); if (f.present) { sum += v; n++; } } const inst = n ? sum / n : 0; st.e = w.step(inst, dt, num(c.params.window, 2)); st.still = sd.step(st.e, dt, num(c.params.stillBelow, 0.05), num(c.params.stillFor, 1.5)); }
      const e = st.e ?? 0; hold(c, "energy", e); hold(c, "norm", clamp(e / Math.max(0.01, num(c.params.max, 1)), 0, 1)); hold(c, "still", st.still ? 1 : 0); } },
  { type: "feature.distance", category: cat, params: [{ name: "a", default: 0, min: 0, max: 7 }, { name: "b", default: 1, min: 0, max: 7 }, { name: "max", default: 3, min: 0.1, unit: "m" }], inputs: () => [], outputs: () => [bundle("distance"), bundle("norm"), bundle("both")],
    help: { summary: "Distance between two people (centres of body a and body b, metres). both = 1 when both are there.", ports: { distance: "metres", norm: "0..1 (distance / max)", both: "0/1" } },
    evaluate(c) { const f = bodyState().frame; const ca = f.bodies[num(c.params.a, 0)], cb = f.bodies[num(c.params.b, 1)]; if (!ca || !cb) { hold(c, "distance", 0); hold(c, "norm", 0); hold(c, "both", 0); return; }
      const mid = (b: typeof ca): P3 => { const j = jointOf(f, f.bodies.indexOf(b), "pelvis"); return [j[0], j[1], j[2]]; }; const d = distance(mid(ca), mid(cb)); hold(c, "distance", d); hold(c, "norm", clamp(d / Math.max(0.1, num(c.params.max, 3)), 0, 1)); hold(c, "both", 1); } },
];
export const bodyFeaturesPlugin: Plugin = { id: "body-features", version: "0.1.0", name: "Body features", description: "Speed, height, spread, zones, energy and stillness from the body input.", requires: [], register(host) { bodyFeatureNodeTypes.forEach((n) => host.registerNodeType(n)); } };
