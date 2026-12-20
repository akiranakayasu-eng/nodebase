// @nodebase/physics — tendon (string) world: mass points, rigid bones (two-sided distance constraints) and tendons (ONE-SIDED distance constraints
// that run around a fixed pulley point and pull a point of the body: they pull, never push, and go slack). The free length of every tendon is given
// at every step (a winch reeling in or out). Engine-independent and deterministic (position-based dynamics, XPBD); the Rapier / Jolt adapters need not
// implement it. App-neutral: a puppet, a crane, a cable robot or a tendon-driven finger is just a different description.
import type { V3 } from "@nodebase/preflight";

export interface TendonPoint { id: string; pos: V3; /** kg */ mass: number; /** fixed in space (an anchor) */ fixed?: boolean }
/** A rigid rod between two points: keeps their distance (pushes and pulls). `length` defaults to the distance at the start. */
export interface TendonBone { a: string; b: string; length?: number; /** m/N, 0 = rigid */ compliance?: number }
/** A string from the winch over a fixed `pulley` point down to `point`. `length` (per step) is the free length between the pulley and the point;
 *  the tendon acts only while the point is farther than `length` (it pulls the point toward the pulley), and is slack otherwise. */
export interface TendonString { id: string; pulley: V3; point: string; /** free length at the start, m (also the default for `step`) */ length: number; /** m/N, 0 = inextensible */ compliance?: number }
export interface TendonWorldDesc { points: TendonPoint[]; bones: TendonBone[]; tendons: TendonString[] }
export interface TendonWorldOptions { gravity?: V3; /** velocity damping per second (default 0.5) */ damping?: number; substeps?: number; iterations?: number; /** a floor: points stay above this y (optional) */ groundY?: number }
export interface TendonWorld {
  /** Advance dt seconds. `lengths`: free length per tendon id (m); a missing id keeps its last value. */
  step(dt: number, lengths?: Record<string, number>): void;
  /** Current position of a point. */
  get(id: string): V3;
  /** All positions. */
  positions(): Record<string, V3>;
  /** Pull force the tendon exerts now (N, 0 while slack), averaged over the last step. */
  tension(id: string): number;
  /** Current free lengths (as last set). */
  lengths(): Record<string, number>;
  reset(): void;
}

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
type M3 = [number, number, number];
const len = (a: V3): number => Math.hypot(a[0], a[1], a[2]);

export function createTendonWorld(desc: TendonWorldDesc, opt: TendonWorldOptions = {}): TendonWorld {
  const ids = desc.points.map((p) => p.id); const idx = new Map(ids.map((id, i) => [id, i]));
  if (idx.size !== ids.length) throw new Error("tendon: duplicate point id");
  const at = (id: string): number => { const i = idx.get(id); if (i === undefined) throw new Error(`tendon: unknown point "${id}"`); return i; };
  const n = ids.length; const g = opt.gravity ?? [0, -9.81, 0]; const damp = opt.damping ?? 0.5; const subs = Math.max(1, Math.round(opt.substeps ?? 8)); const iters = Math.max(1, Math.round(opt.iterations ?? 6));
  const start = desc.points.map((p) => [...p.pos] as M3); const x = start.map((p) => [...p] as M3); const prev = start.map((p) => [...p] as M3); const v = start.map(() => [0, 0, 0] as M3);
  const invM = desc.points.map((p) => (p.fixed || !(p.mass > 0) ? 0 : 1 / p.mass));
  for (const p of desc.points) if (!p.fixed && !(p.mass > 0)) throw new Error(`tendon: point "${p.id}" needs a mass > 0 (or fixed)`);
  const bones = desc.bones.map((b) => { const a = at(b.a), c = at(b.b); const L = b.length ?? len(sub(start[a], start[c])); if (!(L > 0)) throw new Error(`tendon: bone ${b.a}-${b.b} has zero length`); return { a, b: c, L, comp: b.compliance ?? 0 }; });
  const tendons = desc.tendons.map((t) => ({ id: t.id, p: at(t.point), pulley: t.pulley, comp: t.compliance ?? 0, L: t.length, lambda: 0, force: 0 }));
  const byId = new Map(tendons.map((t) => [t.id, t]));
  if (byId.size !== tendons.length) throw new Error("tendon: duplicate tendon id");
  const initialL = tendons.map((t) => t.L);

  function solve(i: number, j: number | null, anchor: V3 | null, L: number, comp: number, h: number, oneSided: boolean, lam: { v: number }): void {
    const pa = x[i]!; const pb = j === null ? anchor! : x[j]!; const d = sub(pa, pb); const dist = len(d); if (dist < 1e-12) return;
    const C = dist - L;
    const w = invM[i]! + (j === null ? 0 : invM[j]!); if (w === 0) return;
    const alpha = comp / (h * h); let dl = (-C - alpha * lam.v) / (w + alpha); if (oneSided) { const nl = Math.min(0, lam.v + dl); dl = nl - lam.v; lam.v = nl; } else lam.v += dl; // a string only pulls: its accumulated multiplier may not turn into a push
    if (dl === 0) return;
    const nx = d[0] / dist, ny = d[1] / dist, nz = d[2] / dist;
    pa[0] += invM[i]! * dl * nx; pa[1] += invM[i]! * dl * ny; pa[2] += invM[i]! * dl * nz;
    if (j !== null) { const q = x[j]!; q[0] -= invM[j]! * dl * nx; q[1] -= invM[j]! * dl * ny; q[2] -= invM[j]! * dl * nz; }
  }

  return {
    step(dt, lengths) {
      if (lengths) for (const [id, L] of Object.entries(lengths)) { const t = byId.get(id); if (t) t.L = Math.max(0, L); }
      const h = dt / subs; for (const t of tendons) t.force = 0;
      for (let s = 0; s < subs; s++) {
        for (let i = 0; i < n; i++) { if (invM[i] === 0) continue; v[i]![0] += g[0] * h; v[i]![1] += g[1] * h; v[i]![2] += g[2] * h; const k = Math.max(0, 1 - damp * h); v[i]![0] *= k; v[i]![1] *= k; v[i]![2] *= k; prev[i] = [...x[i]!] as M3; x[i]![0] += v[i]![0] * h; x[i]![1] += v[i]![1] * h; x[i]![2] += v[i]![2] * h; }
        const lb = bones.map(() => ({ v: 0 })); const lt = tendons.map(() => ({ v: 0 }));
        for (let it = 0; it < iters; it++) {
          bones.forEach((b, k) => solve(b.a, b.b, null, b.L, b.comp, h, false, lb[k]!));
          tendons.forEach((t, k) => solve(t.p, null, t.pulley, t.L, t.comp, h, true, lt[k]!));
          if (opt.groundY !== undefined) for (let i = 0; i < n; i++) if (invM[i] !== 0 && x[i]![1] < opt.groundY) x[i]![1] = opt.groundY;
        }
        tendons.forEach((t, k) => { t.force += (-lt[k]!.v / (h * h)) / subs; });
        for (let i = 0; i < n; i++) { if (invM[i] === 0) continue; v[i]![0] = (x[i]![0] - prev[i]![0]) / h; v[i]![1] = (x[i]![1] - prev[i]![1]) / h; v[i]![2] = (x[i]![2] - prev[i]![2]) / h; }
      }
      for (const t of tendons) t.force = Math.abs(t.force);
    },
    get(id) { return [...x[at(id)]!] as V3; },
    positions() { return Object.fromEntries(ids.map((id, i) => [id, [...x[i]!] as V3])); },
    tension(id) { const t = byId.get(id); if (!t) throw new Error(`tendon: unknown tendon "${id}"`); return t.force; },
    lengths() { return Object.fromEntries(tendons.map((t) => [t.id, t.L])); },
    reset() { for (let i = 0; i < n; i++) { x[i] = [...start[i]!] as M3; prev[i] = [...start[i]!] as M3; v[i] = [0, 0, 0]; } tendons.forEach((t, k) => { t.L = initialL[k]!; t.force = 0; }); },
  };
}
