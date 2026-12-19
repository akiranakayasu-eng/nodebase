// @nodebase/preflight — replay a motion as a dry run, run checks, report pass/fail.
// App-neutral: the app describes its body (BodyDesc) and its motion; checks are plugins.
// Nothing here sends anything to a device.

export type V3 = readonly [number, number, number];
export interface Pose { pos: V3; /** unit quaternion x,y,z,w (optional; identity if absent) */ rot?: readonly [number, number, number, number] }

/** Coarse shapes (decision 12/19: boxes, spheres, capsules; meshes may replace later). */
export type Shape =
  | { kind: "sphere"; r: number }
  | { kind: "capsule"; r: number; /** half length of the axis along local Y */ h: number }
  | { kind: "box"; hx: number; hy: number; hz: number };

export interface JointDesc { id: string; min: number; max: number; /** max speed (unit/s); omit = unchecked */ maxSpeed?: number }
export interface PartDesc { id: string; shape: Shape; /** a foot: checked for ground contact */ foot?: boolean; /** a body part whose tilt is limited */ tiltLimitDeg?: number }
export interface BodyDesc {
  joints: JointDesc[]; parts: PartDesc[];
  /** part id pairs that may touch (neighbours on one joint) */ ignorePairs?: Array<[string, string]>;
  /** ground plane height (default 0) */ groundY?: number;
}
export interface PoseFrame { t: number; jointValues: Record<string, number>; partPoses: Record<string, Pose> }

export type Severity = "fail" | "warn";
export interface Finding { checkId: string; t: number; where: string; message: string; value: number; limit: number; severity: Severity }
export interface Check<O = Record<string, unknown>> { id: string; label: string; run(body: BodyDesc, frames: PoseFrame[], opt: O): Finding[] }

export interface PreflightResult { pass: boolean; findings: Finding[]; checked: number; frames: number; checks: string[] }

export function runPreflight(p: { body: BodyDesc; motion: (t: number) => PoseFrame; duration: number; dt?: number; checks?: Check<any>[]; options?: Record<string, Record<string, unknown>> }): PreflightResult {
  const dt = p.dt ?? 0.05, checks = p.checks ?? standardChecks;
  const frames: PoseFrame[] = [];
  const n = Math.max(1, Math.ceil(p.duration / dt));
  for (let i = 0; i <= n; i++) frames.push(p.motion(Math.min(p.duration, i * dt)));
  const findings: Finding[] = [];
  for (const c of checks) findings.push(...c.run(p.body, frames, p.options?.[c.id] ?? {}));
  findings.sort((a, b) => a.t - b.t);
  return { pass: !findings.some((f) => f.severity === "fail"), findings, checked: checks.length * frames.length, frames: frames.length, checks: checks.map((c) => c.id) };
}

// ---- maths -------------------------------------------------------------
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
function rotate(q: readonly [number, number, number, number] | undefined, v: V3): V3 {
  if (!q) return v;
  const [x, y, z, w] = q, u: V3 = [x, y, z], c = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]] as unknown as V3;
  const t = mul(c, 2), tc: V3 = [u[1] * t[2] - u[2] * t[1], u[2] * t[0] - u[0] * t[2], u[0] * t[1] - u[1] * t[0]];
  return add(add(v, mul(t, w)), tc);
}
/** Segment (a,b) used for sphere (a=b) and capsule; boxes use their circumscribed sphere (coarse, conservative). */
function core(s: Shape, pose: Pose): { a: V3; b: V3; r: number } {
  if (s.kind === "sphere") return { a: pose.pos, b: pose.pos, r: s.r };
  if (s.kind === "capsule") { const d = rotate(pose.rot, [0, s.h, 0]); return { a: sub(pose.pos, d), b: add(pose.pos, d), r: s.r }; }
  return { a: pose.pos, b: pose.pos, r: Math.hypot(s.hx, s.hy, s.hz) };
}
function segDist(a0: V3, a1: V3, b0: V3, b1: V3): number {
  const d1 = sub(a1, a0), d2 = sub(b1, b0), r = sub(a0, b0), a = dot(d1, d1), e = dot(d2, d2), f = dot(d2, r);
  let s: number, t: number; const eps = 1e-12;
  if (a <= eps && e <= eps) { s = 0; t = 0; }
  else if (a <= eps) { s = 0; t = Math.min(1, Math.max(0, f / e)); }
  else {
    const c = dot(d1, r);
    if (e <= eps) { t = 0; s = Math.min(1, Math.max(0, -c / a)); }
    else {
      const b = dot(d1, d2), den = a * e - b * b;
      s = den > eps ? Math.min(1, Math.max(0, (b * f - c * e) / den)) : 0;
      t = (b * s + f) / e;
      if (t < 0) { t = 0; s = Math.min(1, Math.max(0, -c / a)); } else if (t > 1) { t = 1; s = Math.min(1, Math.max(0, (b - c) / a)); }
    }
  }
  const p = add(a0, mul(d1, s)), q = add(b0, mul(d2, t)), d = sub(p, q);
  return Math.sqrt(dot(d, d));
}
const lowestY = (s: Shape, pose: Pose): number => { const c = core(s, pose); return Math.min(c.a[1], c.b[1]) - (s.kind === "box" ? Math.min(s.hx, s.hy, s.hz) : c.r); };
/** Angle (deg) between the part's local +Y axis and world up. */
const tiltDeg = (pose: Pose): number => { const y = rotate(pose.rot, [0, 1, 0]); return (Math.acos(Math.min(1, Math.max(-1, y[1]))) * 180) / Math.PI; };

// ---- standard checks ---------------------------------------------------
export const jointLimitCheck: Check<{ tolerance?: number }> = {
  id: "joint-limit", label: "Joint limit and speed",
  run(body, frames, opt) {
    const tol = opt.tolerance ?? 1e-6, out: Finding[] = [];
    for (const j of body.joints) frames.forEach((f, i) => {
      const v = f.jointValues[j.id]; if (v === undefined) return;
      if (v > j.max + tol) out.push({ checkId: "joint-limit", t: f.t, where: j.id, message: `${j.id} above max`, value: v, limit: j.max, severity: "fail" });
      else if (v < j.min - tol) out.push({ checkId: "joint-limit", t: f.t, where: j.id, message: `${j.id} below min`, value: v, limit: j.min, severity: "fail" });
      if (j.maxSpeed !== undefined && i > 0) { const pv = frames[i - 1].jointValues[j.id], dt = f.t - frames[i - 1].t; if (pv !== undefined && dt > 0) { const sp = Math.abs(v - pv) / dt; if (sp > j.maxSpeed) out.push({ checkId: "joint-limit", t: f.t, where: j.id, message: `${j.id} too fast`, value: sp, limit: j.maxSpeed, severity: "fail" }); } }
    });
    return out;
  },
};

export const collisionCheck: Check<{ margin?: number }> = {
  id: "collision", label: "Part-to-part collision",
  run(body, frames, opt) {
    const margin = opt.margin ?? 0, out: Finding[] = [], ign = new Set((body.ignorePairs ?? []).flatMap(([a, b]) => [a + "|" + b, b + "|" + a]));
    const seen = new Set<string>();
    for (const f of frames) for (let i = 0; i < body.parts.length; i++) for (let j = i + 1; j < body.parts.length; j++) {
      const A = body.parts[i], B = body.parts[j], key = A.id + "|" + B.id;
      if (ign.has(key)) continue;
      const pa = f.partPoses[A.id], pb = f.partPoses[B.id]; if (!pa || !pb) continue;
      const ca = core(A.shape, pa), cb = core(B.shape, pb), d = segDist(ca.a, ca.b, cb.a, cb.b), lim = ca.r + cb.r + margin;
      if (d < lim && !seen.has(key)) { seen.add(key); out.push({ checkId: "collision", t: f.t, where: `${A.id}~${B.id}`, message: `${A.id} touches ${B.id}`, value: d, limit: lim, severity: "fail" }); }
    }
    return out;
  },
};

export const groundCheck: Check<{ tolerance?: number }> = {
  id: "ground", label: "Ground contact",
  run(body, frames, opt) {
    const tol = opt.tolerance ?? 1, gy = body.groundY ?? 0, out: Finding[] = [];
    const feet = body.parts.filter((p) => p.foot), hit = new Set<string>();
    for (const f of frames) {
      let touching = 0;
      for (const p of body.parts) {
        const pose = f.partPoses[p.id]; if (!pose) continue; const low = lowestY(p.shape, pose);
        if (low < gy - tol && !hit.has("pen|" + p.id)) { hit.add("pen|" + p.id); out.push({ checkId: "ground", t: f.t, where: p.id, message: `${p.id} below the ground`, value: low, limit: gy, severity: "fail" }); }
        if (p.foot && Math.abs(low - gy) <= tol) touching++;
      }
      if (feet.length && touching === 0 && !hit.has("air")) { hit.add("air"); out.push({ checkId: "ground", t: f.t, where: "feet", message: "no foot touches the ground", value: 0, limit: 1, severity: "warn" }); }
    }
    return out;
  },
};

export const tiltCheck: Check = {
  id: "tilt", label: "Body tilt",
  run(body, frames) {
    const out: Finding[] = [], hit = new Set<string>();
    for (const p of body.parts) if (p.tiltLimitDeg !== undefined) for (const f of frames) {
      const pose = f.partPoses[p.id]; if (!pose) continue; const a = tiltDeg(pose);
      if (a > p.tiltLimitDeg && !hit.has(p.id)) { hit.add(p.id); out.push({ checkId: "tilt", t: f.t, where: p.id, message: `${p.id} tilts too far`, value: a, limit: p.tiltLimitDeg, severity: "fail" }); }
    }
    return out;
  },
};

export const standardChecks: Check<any>[] = [jointLimitCheck, collisionCheck, groundCheck, tiltCheck];
