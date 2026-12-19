export interface SmaState { x: number; onTime: number; lockTime: number }
export interface SmaParams { tauOn: number; tauOff: number; tOnMax: number; tCool: number; threshold: number }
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
  return { x: s.x, ue, locked: s.lockTime > 0 };
}
