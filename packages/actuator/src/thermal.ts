/** `x` is the wire's thermal state (heating / cooling, first order). `y` and `v` are the body's motion: position and velocity after the mechanical response (see `tauMech`). */
export interface SmaState { x: number; onTime: number; lockTime: number; y?: number; v?: number }
export interface SmaParams {
  tauOn: number; tauOff: number; tOnMax: number; tCool: number; threshold: number;
  /** Mechanical response of the deforming body (seconds, critically damped second order). A soft actuator moves by deforming, so it can never follow a request in a straight line: it starts from rest, speeds up, slows down and arrives without a jerk, whatever timeline or cue asks for the move. 0 turns it off (the old pure first-order lag, which starts at full speed). Default DEFAULT_TAU_MECH. */
  tauMech?: number;
}
/** Default mechanical response time of one segment (s). Assumed, not measured: set it from a measurement in the unit's definition. */
export const DEFAULT_TAU_MECH = 0.25;
/** The firmware has NO on-time protection (read 12/19), so a unit model does not lock. The sender (SendGuard) is the only limiter. */
export const NO_PROTECTION = 1e9;
export const defaultSmaParams: SmaParams = { tauOn: 1.0, tauOff: 1.0, tOnMax: 3.0, tCool: 3.0, threshold: 0.08 };
export const newSmaState = (): SmaState => ({ x: 0, onTime: 0, lockTime: 0 });

/** One step of the SMA wire model: PIC protection (3 s on -> 3 s forced off) + first-order displacement. */
export function stepSma(s: SmaState, u: number, dt: number, p: SmaParams = defaultSmaParams): { x: number; ue: number; locked: boolean } {
  let ue = u;
  if (s.lockTime > 0) {
    ue = 0;
    s.lockTime = Math.max(0, s.lockTime - dt);
  } else if (u > p.threshold) {
    s.onTime += dt;
    if (s.onTime >= p.tOnMax) { s.lockTime = p.tCool; s.onTime = 0; ue = 0; }
  } else {
    s.onTime = 0;
  }
  const tau = ue > s.x ? p.tauOn : p.tauOff;
  s.x += (ue - s.x) * (1 - Math.exp(-dt / tau));
  return { x: stepMech(s, s.x, dt, p.tauMech ?? DEFAULT_TAU_MECH), ue, locked: s.lockTime > 0 };
}

/** The body's own motion toward `target`: critically damped second order (exact step, stable for any dt). Starts from rest; the speed rises then falls; no overshoot. `tau` <= 0 returns the target unchanged. */
export function stepMech(s: SmaState, target: number, dt: number, tau: number): number {
  if (!(tau > 0)) { s.y = target; s.v = 0; return target; }
  const w = 1 / tau, y0 = s.y ?? target, v0 = s.v ?? 0, e0 = y0 - target;
  const k = v0 + w * e0, d = Math.exp(-w * dt);
  s.y = target + (e0 + k * dt) * d; s.v = (v0 - w * k * dt) * d;
  return s.y;
}
