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

/** Cross-entropy method on policy weights. Deterministic for a given seed. */
export function trainCem(o: CemOpts): { weights: Float32Array; history: number[] } {
  const pop = o.popSize ?? 32, iters = o.iters ?? 20, episodes = o.episodes ?? 3;
  const nElite = Math.max(1, Math.round(pop * (o.eliteFrac ?? 0.25)));
  const n = paramCount(o.sizes), rng = mulberry32(o.seed);
  const mean = new Float64Array(n), std = new Float64Array(n).fill(o.initStd ?? 0.5);
  const history: number[] = [];
  for (let it = 0; it < iters; it++) {
    const cands: { w: Float32Array; score: number }[] = [];
    for (let p = 0; p < pop; p++) {
      const w = new Float32Array(n);
      for (let k = 0; k < n; k++) w[k] = mean[k] + std[k] * gauss(rng);
      cands.push({ w, score: evaluate(o.sizes, w, { episodes, seed: o.seed * 1000 + it * 17, envOpts: o.envOpts }) });
    }
    cands.sort((a, b) => b.score - a.score);
    const elite = cands.slice(0, nElite);
    history.push(elite.reduce((s, c) => s + c.score, 0) / nElite);
    for (let k = 0; k < n; k++) {
      const m = elite.reduce((s, c) => s + c.w[k], 0) / nElite;
      const v = elite.reduce((s, c) => s + (c.w[k] - m) ** 2, 0) / nElite;
      mean[k] = m; std[k] = Math.max(Math.sqrt(v), 0.02);
    }
  }
  return { weights: Float32Array.from(mean), history };
}
