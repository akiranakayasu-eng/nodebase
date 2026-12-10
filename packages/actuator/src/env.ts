import { defaultSmaParams, newSmaState, stepSma, type SmaParams, type SmaState } from "./thermal";
import { jointTip } from "./joint";
import { mulberry32 } from "../../core/src";

export interface JointEnvOpts {
  dt?: number; episodeSteps?: number; maxMm?: number;
  /** Per-wire variation (std as a fraction, e.g. 0.15): time constants and deflection gain. Default 0 (ideal). */
  randomize?: number;
  /** Quantize drive to 8-bit DMX values (default false). */
  quantize?: boolean;
  /** Frames of delay between action and drive (network + node latency; default 0). */
  delayFrames?: number;
}

/** One-joint reach task: drive 3 SMA wires (0..1) so the tip reaches a target. obs length 7. */
export class JointEnv {
  readonly dt: number; readonly episodeSteps: number; readonly maxMm: number;
  private sma: SmaState[] = [newSmaState(), newSmaState(), newSmaState()];
  private target: [number, number] = [0, 0];
  private t = 0;
  private params: SmaParams[] = [defaultSmaParams, defaultSmaParams, defaultSmaParams];
  private gains = [1, 1, 1];
  private queue: number[][] = [];
  private readonly randomize: number; private readonly quantize: boolean; private readonly delayFrames: number;
  constructor(o: JointEnvOpts = {}) { this.dt = o.dt ?? 1 / 44; this.episodeSteps = o.episodeSteps ?? 66; this.maxMm = o.maxMm ?? 20; this.randomize = o.randomize ?? 0; this.quantize = o.quantize ?? false; this.delayFrames = Math.max(0, Math.floor(o.delayFrames ?? 0)); }

  reset(seed: number): Float32Array {
    const rng = mulberry32(seed);
    const u = [0, 0, 0].map(() => rng() * 0.8);
    this.target = jointTip(u[0], u[1], u[2], this.maxMm);
    this.sma = [newSmaState(), newSmaState(), newSmaState()];
    this.t = 0;
    // Realism knobs draw from the rng AFTER the target so ideal runs are unchanged.
    const g = () => { const u1 = Math.max(rng(), 1e-12); return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * rng()); };
    const r = this.randomize;
    const f = () => Math.max(0.3, 1 + r * g());
    this.params = [0, 1, 2].map(() => (r > 0 ? { ...defaultSmaParams, tauOn: defaultSmaParams.tauOn * f(), tauOff: defaultSmaParams.tauOff * f() } : defaultSmaParams));
    this.gains = [0, 1, 2].map(() => (r > 0 ? f() : 1));
    this.queue = Array.from({ length: this.delayFrames }, () => [0, 0, 0]);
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
    let u3 = [0, 1, 2].map((i) => Math.max(0, Math.min(1, action[i] ?? 0)));
    if (this.quantize) u3 = u3.map((u) => Math.round(u * 255) / 255);
    if (this.delayFrames > 0) { this.queue.push(u3); u3 = this.queue.shift()!; }
    const xs = this.sma.map((s, i) => {
      const r = stepSma(s, u3[i], this.dt, this.params[i]);
      if (r.locked) locked = true;
      return r.x * this.gains[i];
    });
    const [tx, ty] = jointTip(xs[0], xs[1], xs[2], this.maxMm);
    const dist = Math.hypot(tx - this.target[0], ty - this.target[1]) / this.maxMm;
    this.t++;
    return { obs: this.obs(), reward: -dist - (locked ? 0.05 : 0), done: this.t >= this.episodeSteps };
  }
}
