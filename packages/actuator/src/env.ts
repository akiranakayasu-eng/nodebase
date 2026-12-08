import { defaultSmaParams, newSmaState, stepSma, type SmaState } from "./thermal";
import { jointTip } from "./joint";
import { mulberry32 } from "../../core/src";

export interface JointEnvOpts { dt?: number; episodeSteps?: number; maxMm?: number }

/** One-joint reach task: drive 3 SMA wires (0..1) so the tip reaches a target. obs length 7. */
export class JointEnv {
  readonly dt: number; readonly episodeSteps: number; readonly maxMm: number;
  private sma: SmaState[] = [newSmaState(), newSmaState(), newSmaState()];
  private target: [number, number] = [0, 0];
  private t = 0;
  private lastLocked = 0;
  constructor(o: JointEnvOpts = {}) { this.dt = o.dt ?? 1 / 44; this.episodeSteps = o.episodeSteps ?? 66; this.maxMm = o.maxMm ?? 20; }

  reset(seed: number): Float32Array {
    const rng = mulberry32(seed);
    const u = [0, 0, 0].map(() => rng() * 0.8);
    this.target = jointTip(u[0], u[1], u[2], this.maxMm);
    this.sma = [newSmaState(), newSmaState(), newSmaState()];
    this.t = 0;
    return this.obs();
  }

  private obs(): Float32Array {
    const p = defaultSmaParams;
    return Float32Array.of(
      this.sma[0].x, this.sma[1].x, this.sma[2].x,
      Math.max(...this.sma.map((s) => s.onTime)) / p.tOnMax,
      Math.max(...this.sma.map((s) => s.lockTime)) / p.tCool,
      this.target[0] / this.maxMm, this.target[1] / this.maxMm,
    );
  }

  step(action: Float32Array): { obs: Float32Array; reward: number; done: boolean } {
    let locked = false;
    const xs = this.sma.map((s, i) => {
      const u = Math.max(0, Math.min(1, action[i] ?? 0));
      const r = stepSma(s, u, this.dt, defaultSmaParams);
      if (r.locked) locked = true;
      return r.x;
    });
    const [tx, ty] = jointTip(xs[0], xs[1], xs[2], this.maxMm);
    const dist = Math.hypot(tx - this.target[0], ty - this.target[1]) / this.maxMm;
    this.t++;
    return { obs: this.obs(), reward: -dist - (locked ? 0.05 : 0), done: this.t >= this.episodeSteps };
  }
}
