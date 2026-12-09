import type { JobFn } from "./host";

/** Minimal Worker shape: works with Web Worker and worker_threads (wrap with a tiny adapter). */
export interface WorkerLike {
  postMessage(m: unknown): void;
  onmessage: ((m: { data: unknown }) => void) | null;
  terminate(): void;
}
type Down = { type: "run"; job: string; args: unknown };
type Up = { type: "progress"; progress: number; metrics?: Record<string, number> } | { type: "done"; result: unknown } | { type: "error"; message: string };

/**
 * Parent side. `runner(jobId)` returns a JobFn: it spawns a Worker, forwards progress,
 * and terminates the Worker as soon as cancelled() becomes true (polled every `pollMs`).
 */
export function createWorkerRunner(spawn: () => WorkerLike, opts: { pollMs?: number } = {}) {
  const poll = opts.pollMs ?? 10;
  const timer = globalThis as unknown as { setInterval(f: () => void, ms: number): unknown; clearInterval(h: unknown): void };
  return (job: string): JobFn => (args, emit, cancelled) => new Promise((resolve, reject) => {
    const w = spawn();
    let settled = false;
    const finish = (f: () => void) => { if (settled) return; settled = true; timer.clearInterval(h); f(); };
    const h = timer.setInterval(() => { if (cancelled()) finish(() => { w.terminate(); resolve({ cancelled: true }); }); }, poll);
    w.onmessage = ({ data }) => {
      const m = data as Up;
      if (m.type === "progress") emit(m.progress, m.metrics);
      else if (m.type === "done") finish(() => { w.terminate(); resolve(m.result); });
      else if (m.type === "error") finish(() => { w.terminate(); reject(new Error(m.message)); });
    };
    w.postMessage({ type: "run", job, args } satisfies Down);
  });
}

/** Worker side: call with the job table and the worker's port (self / parentPort adapter). */
export function serveJobs(jobs: Record<string, JobFn>, port: { postMessage(m: unknown): void; onmessage: ((m: { data: unknown }) => void) | null }) {
  port.onmessage = async ({ data }) => {
    const m = data as Down; if (m.type !== "run") return;
    const fn = jobs[m.job];
    if (!fn) { port.postMessage({ type: "error", message: `unknown job ${m.job}` } satisfies Up); return; }
    try {
      const result = await fn(m.args, (progress, metrics) => port.postMessage({ type: "progress", progress, metrics } satisfies Up), () => false);
      port.postMessage({ type: "done", result } satisfies Up);
    } catch (e) { port.postMessage({ type: "error", message: String(e) } satisfies Up); }
  };
}
