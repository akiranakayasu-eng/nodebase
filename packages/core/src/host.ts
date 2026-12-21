import type { Graph } from "./graph";
import type { EngineMessage, HostEvent, PanelApi } from "./registry";

const defer = (f: () => void) => (globalThis as unknown as { setTimeout(f: () => void, ms: number): unknown }).setTimeout(f, 0);

export type JobFn = (args: unknown, emit: (progress: number, metrics?: Record<string, number>) => void, cancelled: () => boolean) => unknown | Promise<unknown>;

export interface HostEngine { setParam(id: string, key: string, v: unknown, o?: { record?: boolean }): void; output(id: string, port: string): unknown }

/**
 * Host: gives panels a PanelApi, applies EngineMessages and runs jobs.
 * Jobs run asynchronously (next macrotask). A synchronous JobFn cannot be interrupted while it runs;
 * it sees `cancelled()` only between its own steps, and events are delivered when it returns or awaits.
 * Real-time cancel/progress for heavy jobs needs a Worker-based runner (follow-up).
 */
/** What a host with a node selection (the app) lets panels do. */
export interface HostSelection { select(nodes: string[], options?: { reveal?: boolean }): void; get(): string[] }
export function createHost(graph: Graph, engine: HostEngine, jobs: Record<string, JobFn>, selection?: HostSelection) {
  const listeners = new Set<(e: HostEvent) => void>(); const tickListeners = new Set<(e: HostEvent) => void>();
  const cancelFlags = new Map<string, boolean>();
  let mode: "sim" | "device" | "both" = "sim";
  let stopped = false;
  const emit = (e: HostEvent) => { if (e.type !== "tick") listeners.forEach((l) => l(e)); tickListeners.forEach((l) => l(e)); }; // tick listeners get every event; the rest get everything but ticks

  function send(msg: EngineMessage) {
    switch (msg.type) {
      case "setParam": if (msg.record === false) engine.setParam(msg.node, msg.key, msg.value, { record: false }); else engine.setParam(msg.node, msg.key, msg.value); emit({ type: "graphChanged" }); break;
      case "setMode": { const changed = mode !== msg.mode; mode = msg.mode; emit({ type: "mode", mode }); if (changed) emit({ type: "stop", reason: "mode" }); break; }
      case "stopAll": stopped = true; for (const k of cancelFlags.keys()) cancelFlags.set(k, true); emit({ type: "stop", reason: "stopAll" }); break;
      case "stopOutputs": emit({ type: "stop", reason: msg.reason ?? "output-off" }); break;
      case "cancelJob": if (cancelFlags.has(msg.job)) cancelFlags.set(msg.job, true); break;
      case "runJob": {
        const fn = jobs[msg.job];
        if (!fn) { emit({ type: "jobDone", job: msg.job, ok: false, result: `unknown job ${msg.job}` }); break; }
        stopped = false; cancelFlags.set(msg.job, false);
        defer(async () => {
          try {
            const result = await fn(msg.args, (progress, metrics) => emit({ type: "jobProgress", job: msg.job, progress, metrics }), () => cancelFlags.get(msg.job) === true);
            emit({ type: "jobDone", job: msg.job, ok: true, result });
          } catch (err) {
            emit({ type: "jobDone", job: msg.job, ok: false, result: String(err) });
          } finally { cancelFlags.delete(msg.job); }
        });
        break;
      }
    }
  }
  const api: PanelApi = {
    getGraph: () => graph,
    getOutput: (n, p) => engine.output(n, p),
    send,
    on(l, o) { if (o?.tick) { tickListeners.add(l); return () => tickListeners.delete(l); } listeners.add(l); return () => listeners.delete(l); },
    select: (nodes, o) => selection?.select(nodes, o),
    getSelection: () => selection?.get() ?? [],
  };
  return { api, send, emit, get mode() { return mode; }, get stopped() { return stopped; } };
}
