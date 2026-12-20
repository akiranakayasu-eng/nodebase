// Herd brain: perception -> mood -> action, for N individuals in a 2D world [0,1]^2.
// Zones (repulsion > orientation/attraction, blind cone) follow Couzin et al. 2002 (eqns 1-3). Table 1 of that paper gives only explored ranges; see provenance.ts for what each number is.
// Anchored individuals (tentacles, garden eels) keep their position; only mood/drive change. Free individuals also steer.
import { PARAM_INFO } from "./provenance";

export type Response = 0 | 1 | 2; // 0 ignore, 1 retreat (threat), 2 approach
export interface HerdParams { count: number; seed: number; anchored: boolean; zor: number; zoo: number; zoa: number; blindDeg: number; speed: number; turnDegS: number; sensRange: number; sensSpread: number; attackS: number; releaseS: number; contagion: number; friendly: number; ignore: number; bodyLen: number }
export const defaultHerdParams = (): HerdParams => ({ count: 100, seed: 1, anchored: false, bodyLen: 0.02, ...Object.fromEntries(PARAM_INFO.map((p) => [p.name, p.default])) } as unknown as HerdParams);

export interface Herd { n: number; x: Float32Array; y: Float32Array; vx: Float32Array; vy: Float32Array; mood: Float32Array; sens: Float32Array; resp: Uint8Array; drive: Float32Array; away: Float32Array; hx: Float32Array; hy: Float32Array }  // hx,hy: unit vector from the individual to its nearest perceived viewer

export function rng(seed: number): () => number { let s = (seed * 2654435761) >>> 0 || 1; return () => { s += 0x6d2b79f5; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function createHerd(p: HerdParams): Herd {
  const n = Math.max(1, Math.round(p.count)), r = rng(p.seed), cols = Math.ceil(Math.sqrt(n));
  const h: Herd = { n, x: new Float32Array(n), y: new Float32Array(n), vx: new Float32Array(n), vy: new Float32Array(n), mood: new Float32Array(n), sens: new Float32Array(n), resp: new Uint8Array(n), drive: new Float32Array(n), away: new Float32Array(n), hx: new Float32Array(n), hy: new Float32Array(n) };
  for (let i = 0; i < n; i++) {
    if (p.anchored) { h.x[i] = ((i % cols) + 0.5) / cols; h.y[i] = (Math.floor(i / cols) + 0.5) / cols; } else { h.x[i] = r(); h.y[i] = r(); }
    const a = r() * 2 * Math.PI; h.vx[i] = Math.cos(a); h.vy[i] = Math.sin(a);
    h.sens[i] = p.sensRange * Math.max(0.05, 1 + p.sensSpread * (r() * 2 - 1));
    const u = r(); h.resp[i] = u < p.ignore ? 0 : u < p.ignore + p.friendly ? 2 : 1;
  }
  return h;
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
/** Viewer stimulus for individual i: linear fall-off inside its own perception radius (no source for the shape: placeholder). Also returns the unit vector toward the nearest viewer. */
function perceive(h: Herd, i: number, vxs: ArrayLike<number>, vys: ArrayLike<number>): { s: number; dx: number; dy: number } {
  let s = 0, dx = 0, dy = 0;
  for (let k = 0; k < vxs.length; k++) {
    const ex = vxs[k] - h.x[i], ey = vys[k] - h.y[i], d = Math.hypot(ex, ey), v = clamp01(1 - d / h.sens[i]);
    if (v > s) { s = v; dx = d > 1e-9 ? ex / d : 0; dy = d > 1e-9 ? ey / d : 0; }
  }
  return { s, dx, dy };
}

/** One step. viewers are positions in world units. Deterministic for a given seed. */
export function stepHerd(h: Herd, p: HerdParams, dt: number, vxs: ArrayLike<number>, vys: ArrayLike<number>): void {
  const n = h.n, zr = p.zor * p.bodyLen, zo = zr + p.zoo * p.bodyLen, za = zo + p.zoa * p.bodyLen, cosBlind = Math.cos(((180 - p.blindDeg / 2) * Math.PI) / 180);
  const mood0 = Float32Array.from(h.mood), nvx = new Float32Array(n), nvy = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    // --- perception & social contagion (neighbours inside the attraction zone raise my mood by their mood) ---
    const { s, dx, dy } = perceive(h, i, vxs, vys);
    let nb = 0, nm = 0, rx = 0, ry = 0, ox = 0, oy = 0, ax = 0, ay = 0, nr = 0, no = 0, na = 0;
    for (let j = 0; j < n; j++) {
      if (j === i) continue;
      const ex = h.x[j] - h.x[i], ey = h.y[j] - h.y[i], d = Math.hypot(ex, ey);
      if (d > za || d < 1e-9) continue;
      const ux = ex / d, uy = ey / d;
      if (!p.anchored && h.vx[i] * ux + h.vy[i] * uy < cosBlind) continue; // blind cone behind (Couzin 2002)
      nb++; nm += mood0[j];
      if (d < zr) { rx -= ux; ry -= uy; nr++; } else if (d < zo) { const vl = Math.hypot(h.vx[j], h.vy[j]) || 1; ox += h.vx[j] / vl; oy += h.vy[j] / vl; no++; } else { ax += ux; ay += uy; na++; }
    }
    const social = nb ? (nm / nb) * p.contagion : 0, active = h.resp[i] === 0 ? 0 : 1;
    const target = clamp01(s * active + social * (1 - s * active));
    const tau = target > mood0[i] ? p.attackS : p.releaseS;
    h.mood[i] = clamp01(mood0[i] + ((target - mood0[i]) * Math.min(1, dt / Math.max(1e-3, tau))));
    h.drive[i] = h.mood[i];
    h.away[i] = h.resp[i] === 1 ? -1 : h.resp[i] === 2 ? 1 : 0; // direction of the response relative to the nearest viewer
    h.hx[i] = dx; h.hy[i] = dy;
    if (p.anchored) continue;
    // --- steering: repulsion has priority; otherwise orientation + attraction; viewers add retreat/approach by mood ---
    let tx = 0, ty = 0;
    if (nr) { tx = rx; ty = ry; } else if (no || na) { tx = ox + ax; ty = oy + ay; }
    tx += dx * h.away[i] * h.mood[i] * 2; ty += dy * h.away[i] * h.mood[i] * 2;
    const tl = Math.hypot(tx, ty);
    if (tl < 1e-9) { nvx[i] = h.vx[i]; nvy[i] = h.vy[i]; continue; }
    tx /= tl; ty /= tl;
    const cur = Math.atan2(h.vy[i], h.vx[i]); let da = Math.atan2(ty, tx) - cur; da = Math.atan2(Math.sin(da), Math.cos(da));
    const lim = (p.turnDegS * Math.PI / 180) * dt, na2 = cur + Math.max(-lim, Math.min(lim, da));
    nvx[i] = Math.cos(na2); nvy[i] = Math.sin(na2);
  }
  if (!p.anchored) for (let i = 0; i < n; i++) {
    h.vx[i] = nvx[i]; h.vy[i] = nvy[i];
    h.x[i] += h.vx[i] * p.speed * p.bodyLen * dt; h.y[i] += h.vy[i] * p.speed * p.bodyLen * dt; // speed in body lengths per second (Couzin 2002 units)
    // reflect at the walls of the unit world
    if (h.x[i] < 0 || h.x[i] > 1) { h.vx[i] = -h.vx[i]; h.x[i] = clamp01(h.x[i]); } if (h.y[i] < 0 || h.y[i] > 1) { h.vy[i] = -h.vy[i]; h.y[i] = clamp01(h.y[i]); }
  }
}
