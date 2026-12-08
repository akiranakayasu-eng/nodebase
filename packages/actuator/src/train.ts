import { JointEnv, type JointEnvOpts } from "./env";
import { mlpForward, paramCount } from "./mlp";
import { mulberry32 } from "../../core/src";

export function evaluate(sizes: number[], weights: ArrayLike<number>, o: { episodes: number; seed: number; envOpts?: JointEnvOpts }): number {
  const env = new JointEnv(o.envOpts);
  let total = 0;
  for (let e = 0; e < o.episodes; e++) {
    let obs = env.reset(o.seed + e);
    for (;;) {
      const r = env.step(mlpForward(sizes, weights, obs));
      total += r.reward; obs = r.obs;
      if (r.done) break;
    }
  }
  return total / o.episodes;
}

function gauss(rng: () => number): number {
  const u = Math.max(rng(), 1e-12);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng());
}

export interface CemOpts { sizes: number[]; popSize?: number; eliteFrac?: number; iters?: number; episodes?: number; seed: number; envOpts?: JointEnvOpts; initStd?: number }

/** Cross-entropy method on policy weights, one iteration per step(). Deterministic for a given seed. */
export class CemTrainer {
  private readonly pop: number; private readonly episodes: number; private readonly nElite: number;
  private readonly n: number; private readonly rng: () => number;
  private readonly mean: Float64Array; private readonly std: Float64Array;
  iteration = 0;
  readonly history: number[] = [];
  constructor(private readonly o: CemOpts) {
    this.pop = o.popSize ?? 32; this.episodes = o.episodes ?? 3;
    this.nElite = Math.max(1, Math.round(this.pop * (o.eliteFrac ?? 0.25)));
    this.n = paramCount(o.sizes); this.rng = mulberry32(o.seed);
    this.mean = new Float64Array(this.n); this.std = new Float64Array(this.n).fill(o.initStd ?? 0.5);
  }
  get weights(): Float32Array { return Float32Array.from(this.mean); }
  /** Runs one iteration; returns the elite mean score. */
  step(): number {
    const { o, n, mean, std, rng } = this;
    const cands: { w: Float32Array; score: number }[] = [];
    for (let p = 0; p < this.pop; p++) {
      const w = new Float32Array(n);
      for (let k = 0; k < n; k++) w[k] = mean[k] + std[k] * gauss(rng);
      cands.push({ w, score: evaluate(o.sizes, w, { episodes: this.episodes, seed: o.seed * 1000 + this.iteration * 17, envOpts: o.envOpts }) });
    }
    cands.sort((a, b) => b.score - a.score);
    const elite = cands.slice(0, this.nElite);
    const sc = elite.reduce((s, c) => s + c.score, 0) / this.nElite;
    this.history.push(sc);
    for (let k = 0; k < n; k++) {
      const m = elite.reduce((s, c) => s + c.w[k], 0) / this.nElite;
      const v = elite.reduce((s, c) => s + (c.w[k] - m) ** 2, 0) / this.nElite;
      mean[k] = m; std[k] = Math.max(Math.sqrt(v), 0.02);
    }
    this.iteration++;
    return sc;
  }
}

export function trainCem(o: CemOpts): { weights: Float32Array; history: number[] } {
  const t = new CemTrainer(o);
  for (let it = 0; it < (o.iters ?? 20); it++) t.step();
  return { weights: t.weights, history: t.history };
}
