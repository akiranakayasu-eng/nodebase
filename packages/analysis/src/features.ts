// Features and links for interactive input (pure, stateful, time-stepped). No UI, no device, no app names.
// Features turn a stream of positions into numbers and events (speed, energy, zone enter/exit, stillness); links turn one number into another
// (smooth with attack/release, range map with a curve, trigger with hysteresis, hold, cooldown, quantise).

const finite = (v: number, d = 0) => (Number.isFinite(v) ? v : d);
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

// ---------------- links ----------------
/** Smoothing with separate rise (attack) and fall (release) times, in seconds (0 = no smoothing). One-pole, exact for any dt. */
export class Smoother {
  y: number | undefined;
  step(x: number, dt: number, attack: number, release: number): number {
    x = finite(x); if (this.y === undefined || !(dt > 0)) { this.y ??= x; return this.y; }
    const tau = x > this.y ? attack : release; this.y = tau <= 1e-6 ? x : this.y + (x - this.y) * (1 - Math.exp(-dt / tau)); return this.y;
  }
  reset(): void { this.y = undefined; }
}
export type Curve = "linear" | "ease-in" | "ease-out" | "s-curve" | "exp" | "log";
/** Shape a 0..1 value: "ease-in" slow start (x²), "ease-out" fast start, "s-curve" slow at both ends, "exp" / "log" stronger bends. */
export function shape(t: number, curve: Curve = "linear"): number {
  t = clamp(finite(t), 0, 1);
  switch (curve) {
    case "ease-in": return t * t; case "ease-out": return 1 - (1 - t) * (1 - t); case "s-curve": return t * t * (3 - 2 * t);
    case "exp": return (Math.exp(4 * t) - 1) / (Math.exp(4) - 1); case "log": return Math.log1p(9 * t) / Math.log(10); default: return t;
  }
}
/** Map a value from [inLo, inHi] to [outLo, outHi] through a curve. clamp: stay inside the output range; invert: flip the input range. */
export function mapRange(x: number, o: { inLo: number; inHi: number; outLo: number; outHi: number; curve?: Curve; clamp?: boolean; invert?: boolean }): number {
  const span = o.inHi - o.inLo; let t = Math.abs(span) < 1e-12 ? 0 : (finite(x) - o.inLo) / span; if (o.clamp !== false) t = clamp(t, 0, 1);
  if (o.invert) t = 1 - t;
  const s = o.clamp !== false ? shape(t, o.curve) : t < 0 || t > 1 ? t : shape(t, o.curve);
  return o.outLo + (o.outHi - o.outLo) * s;
}
/** Quantise to `steps` equal levels across [lo, hi] (steps 1 = always lo). With `levels` (ascending), snap to the nearest of them instead. */
export function quantize(x: number, steps: number, lo = 0, hi = 1, levels?: number[]): number {
  x = finite(x);
  if (levels?.length) { let best = levels[0]; for (const l of levels) if (Math.abs(l - x) < Math.abs(best - x)) best = l; return best; }
  const n = Math.max(1, Math.round(steps)); if (n === 1) return lo; const t = clamp((x - lo) / (hi - lo || 1), 0, 1);
  return lo + (Math.round(t * (n - 1)) / (n - 1)) * (hi - lo);
}
/** A trigger with hysteresis: on when the value rises above `on`, off when it falls below `off`. `hold` keeps it on at least that many seconds;
 *  `cooldown` blocks the next rise for that many seconds after it went off (so jitter around the threshold cannot machine-gun). */
export class Trigger {
  on = false; private heldFor = 0; private coolFor = Infinity;
  /** Returns { state, rise, fall } for this step; rise / fall are true for one step only. */
  step(x: number, dt: number, o: { on: number; off?: number; hold?: number; cooldown?: number }): { state: boolean; rise: boolean; fall: boolean } {
    x = finite(x); const off = Math.min(o.off ?? o.on, o.on); dt = Math.max(0, dt); let rise = false, fall = false;
    if (this.on) { this.heldFor += dt; if (x < off && this.heldFor >= (o.hold ?? 0)) { this.on = false; fall = true; this.coolFor = 0; } }
    else { this.coolFor += dt; if (x >= o.on && this.coolFor >= (o.cooldown ?? 0)) { this.on = true; rise = true; this.heldFor = 0; } }
    return { state: this.on, rise, fall };
  }
  reset(): void { this.on = false; this.heldFor = 0; this.coolFor = Infinity; }
}
/** Keep the highest value for `hold` seconds, then let it fall at `fall` units per second (a peak meter). */
export class PeakHold {
  v = 0; private t = 0;
  step(x: number, dt: number, hold: number, fall: number): number {
    x = finite(x); dt = Math.max(0, dt);
    if (x >= this.v) { this.v = x; this.t = 0; } else { this.t += dt; if (this.t > hold) this.v = Math.max(x, this.v - fall * (this.t - hold > dt ? dt : this.t - hold)); }
    return this.v;
  }
}

// ---------------- features ----------------
export type P3 = [number, number, number];
/** Speed (m/s) of a point from successive positions. Ignores a missing point (confidence 0) and restarts after a gap. */
export class SpeedTracker {
  private prev: P3 | null = null; v: P3 = [0, 0, 0];
  step(p: P3 | null, dt: number): number {
    if (!p || !(dt > 0)) { if (!p) this.prev = null; if (!p) this.v = [0, 0, 0]; return Math.hypot(...this.v); }
    if (this.prev) this.v = [(p[0] - this.prev[0]) / dt, (p[1] - this.prev[1]) / dt, (p[2] - this.prev[2]) / dt]; this.prev = p; return Math.hypot(...this.v);
  }
}
/** The mean of a value over the last `window` seconds (a moving average that works with uneven steps). */
export class WindowMean {
  private s: { t: number; v: number }[] = []; private t = 0;
  step(v: number, dt: number, window: number): number {
    this.t += Math.max(0, dt); this.s.push({ t: this.t, v: finite(v) }); const lo = this.t - Math.max(0.05, window); while (this.s.length > 1 && this.s[0].t < lo) this.s.shift();
    let a = 0; for (const e of this.s) a += e.v; return a / this.s.length;
  }
  reset(): void { this.s = []; this.t = 0; }
}
export interface Zone { x0: number; z0: number; x1: number; z1: number }
/** A rectangle on the floor (x, z in metres, any corner order). Reports inside, enter and exit pulses and the time spent inside (s). */
export class ZoneTracker {
  inside = false; dwell = 0;
  step(p: P3 | null, dt: number, z: Zone): { inside: boolean; enter: boolean; exit: boolean; dwell: number } {
    const now = !!p && p[0] >= Math.min(z.x0, z.x1) && p[0] <= Math.max(z.x0, z.x1) && p[2] >= Math.min(z.z0, z.z1) && p[2] <= Math.max(z.z0, z.z1);
    const enter = now && !this.inside, exit = !now && this.inside; this.inside = now; this.dwell = now ? (enter ? 0 : this.dwell + Math.max(0, dt)) : 0;
    return { inside: now, enter, exit, dwell: this.dwell };
  }
}
/** "Still" when the value stayed below `below` for `for` seconds. */
export class StillDetector {
  private quiet = 0; still = false;
  step(x: number, dt: number, below: number, forSeconds: number): boolean { this.quiet = finite(x) < below ? this.quiet + Math.max(0, dt) : 0; this.still = this.quiet >= forSeconds; return this.still; }
}
/** Distance between two points (m). */
export const distance = (a: P3, b: P3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
