import { CemTrainer, type CemOpts } from "./train";

export interface TrainJobArgs extends Partial<Omit<CemOpts, "seed">> { seed?: number }
export interface TrainJobResult { sizes: number[]; weights: number[]; history: number[]; cancelled: boolean }
export type JobFn = (args: unknown, emit: (progress: number, metrics?: Record<string, number>) => void, cancelled: () => boolean) => TrainJobResult;

/** Host-side job: runs CEM iterations, reports progress after each, stops early when cancelled. */
export const runTrainJob: JobFn = (raw, emit, cancelled) => {
  const a = (raw ?? {}) as TrainJobArgs;
  const sizes = a.sizes ?? [7, 16, 3];
  const iters = a.iters ?? 50;
  const t = new CemTrainer({ ...a, sizes, seed: a.seed ?? 1 });
  let stopped = false;
  for (let i = 0; i < iters; i++) {
    if (cancelled()) { stopped = true; break; }
    const best = t.step();
    emit((i + 1) / iters, { iteration: i + 1, best });
  }
  return { sizes, weights: Array.from(t.weights), history: t.history.slice(), cancelled: stopped };
};

/** Job table a host can register: job id -> function. */
export const actuatorJobs: Record<string, JobFn> = { "actuator.train": runTrainJob };
