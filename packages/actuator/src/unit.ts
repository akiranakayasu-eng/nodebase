// ユニット定義と群（数千本）。1 本の定義（関節数・4 方位・曲げ量・熱の係数）を直すと、それを参照する全部の本数に反映される。
// 1 本ごとの違い（個体差・置き場所）は定義とは別の欄で、定義を直しても消えない。
// A unit DEFINITION (segments, 4 bearings, bend, thermal coefficients) is shared by reference: edit it and every instance that points to it follows.
// Per-instance differences (spread, placement) live apart from it and survive a definition edit.
import { NO_PROTECTION, defaultSmaParams, newSmaState, stepSma, type SmaParams, type SmaState } from "./thermal";
import { jointTip4, jointTipN } from "./bend4";

export interface UnitDef {
  id: string;
  /** Number of 4-bearing segments in series: 1, 2 or 3 (structure). */
  segments: number;
  /** Tip deflection of one segment at full drive. UNCONFIRMED rough estimate (about 13 mm, +-30-50%), see bend4.ts. */
  maxMm: number;
  /** Optional structure (design mode). Defaults reproduce the 4-bearing Tentacles Fever unit. Angles of the SMA wires around the axis in degrees, default [0,90,180,270]. */
  wires?: number[];
  /** Length of one segment in mm (default 110/segments is not assumed: default 110). Unconfirmed for the hand. */
  segLenMm?: number;
  /** Outer diameter in mm (default 5). */
  diaMm?: number;
  tauOn: number; tauOff: number;
  /** Mechanical response (s): how the deforming body speeds up and slows down toward what is asked (critically damped). Part of the actuator's own specification, so every timeline, cue and gesture sees the same acceleration and deceleration. 0 = none. Default DEFAULT_TAU_MECH (assumed, not measured). */
  tauMech?: number;
  tOnMax: number; tCool: number; threshold: number;
}
export const defaultUnitDef: UnitDef = { id: "fever4", segments: 1, maxMm: 13, tauOn: defaultSmaParams.tauOn, tauOff: defaultSmaParams.tauOff, tOnMax: NO_PROTECTION, tCool: 0, threshold: defaultSmaParams.threshold };

/** One placed tentacle: which definition it uses, where it is, and its own spread seed. Not part of the definition. */
export interface UnitInstance {
  unit: string; x: number; y: number; z?: number;
  /** Optional orientation of the root frame (degrees): yaw about z, then tilt about y. Used when a unit is placed on a body (e.g. a finger on a palm). */
  yawDeg?: number; tiltDeg?: number;
}
export const wiresOf = (d: UnitDef): number[] => d.wires && d.wires.length >= 2 ? d.wires : [0, 90, 180, 270];

const mulberry = (a: number) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** Spread of each instance (fixed by the seed and the index): time-constant scale and bend gain. 0 = identical copies. */
export function instanceSpread(index: number, seed: number, variation: number): { tauScale: number; gain: number } {
  const r = mulberry(seed * 7919 + index * 104729 + 1);
  const a = r(), b = r();
  return { tauScale: 1 + variation * (a * 2 - 1), gain: 1 + variation * (b * 2 - 1) };
}

export interface Swarm {
  readonly count: number;
  /** Drive values per instance: segments*wires numbers (E,N,W,S per segment for the default 4 wires). Layout: unit offset + seg*wires + wire; one value broadcasts to all. */
  step(drive: Float32Array, dt: number): { tipX: Float32Array; tipY: Float32Array; x: Float32Array; locked: Float32Array };
  /** Replace the definition. The thermal state of every wire is kept when the structure (segments) is unchanged. */
  setDef(def: UnitDef): void;
  /** How many instances use a definition (to say "N tentacles are affected" before a structural edit). */
  usedBy(unitId: string): number;
}

export function createSwarm(instances: UnitInstance[], defs: UnitDef[], opts: { seed?: number; variation?: number } = {}): Swarm {
  const seed = opts.seed ?? 1, variation = opts.variation ?? 0;
  const byId = new Map(defs.map((d) => [d.id, d]));
  let lay: { seg: number[]; off: number[]; total: number } | null = null;
  let states: SmaState[] = [];
  const layout = () => { const seg: number[] = [], off: number[] = []; let t = 0; for (const it of instances) { const d = byId.get(it.unit) ?? defs[0]; seg.push(d.segments * wiresOf(d).length); off.push(t); t += d.segments * wiresOf(d).length; } return { seg, off, total: t }; };
  const build = () => { const nl = layout(); const same = lay && lay.total === nl.total && lay.seg.every((s, i) => s === nl.seg[i]); lay = nl; if (!same) states = Array.from({ length: nl.total }, newSmaState); };
  build();
  const params = (d: UnitDef, i: number): { p: SmaParams; gain: number } => {
    const s = instanceSpread(i, seed, variation);
    return { p: { tauOn: d.tauOn * s.tauScale, tauOff: d.tauOff * s.tauScale, tauMech: d.tauMech, tOnMax: d.tOnMax, tCool: d.tCool, threshold: d.threshold }, gain: s.gain };
  };
  return {
    get count() { return instances.length; },
    step(drive, dt) {
      const n = instances.length, L = lay!;
      const tipX = new Float32Array(n), tipY = new Float32Array(n), xo = new Float32Array(n), lk = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const d = byId.get(instances[i].unit) ?? defs[0], { p, gain } = params(d, i);
        let tx = 0, ty = 0, xm = 0, locked = 0;
        const wa = wiresOf(d), nw = wa.length;
        for (let sg = 0; sg < d.segments; sg++) {
          const xs: number[] = new Array(nw).fill(0);
          for (let w = 0; w < nw; w++) {
            const di = L.off[i] + sg * nw + w, u = drive.length === 1 ? drive[0] : (drive[di] ?? 0);
            const r = stepSma(states[di], u, dt, p); xs[w] = r.x; if (r.locked) locked = 1; if (r.x > xm) xm = r.x;
          }
          const [dx, dy] = nw === 4 && !d.wires ? jointTip4(xs[0], xs[1], xs[2], xs[3], d.maxMm * gain) : jointTipN(xs, wa, d.maxMm * gain); tx += dx; ty += dy;
        }
        tipX[i] = tx; tipY[i] = ty; xo[i] = xm; lk[i] = locked;
      }
      return { tipX, tipY, x: xo, locked: lk };
    },
    setDef(def) { byId.set(def.id, def); const i = defs.findIndex((d) => d.id === def.id); if (i >= 0) defs[i] = def; build(); },
    usedBy(unitId) { return instances.filter((it) => (byId.get(it.unit) ?? defs[0]).id === unitId).length; },
  };
}
