import type { IODef, IOTickContext, IOStopContext, StopReason } from "./registry";

/** Where payloads go: the desktop shell's `nodebaseIO.send(adapterId, payload)`; nothing in a plain browser. */
export type IOSend = (adapterId: string, payload: unknown) => void;

/** Run every registered adapter's `onTick` once. One adapter failing is reported through `onError` and does not stop the others or the engine. */
export function runIOTick(ios: Iterable<IODef>, engine: { time: number; output(id: string, port: string): unknown }, send: IOSend | undefined, onError?: (id: string, e: unknown) => void): void {
  for (const io of ios) {
    if (!io.onTick) continue;
    const ctx: IOTickContext = { time: engine.time, output: (id, port) => engine.output(id, port), send: (payload) => send?.(io.id, payload) };
    try { io.onTick(ctx); } catch (e) { onError?.(io.id, e); }
  }
}

/** Tell every adapter that outputs must go quiet (Stop all, mode change, output OFF, close, quit). Each adapter's onStop runs; one failing is reported and does not stop the others. */
export function runIOStop(ios: Iterable<IODef>, reason: StopReason, send: IOSend | undefined, onError?: (id: string, e: unknown) => void): number {
  let n = 0;
  for (const io of ios) {
    if (!io.onStop) continue;
    const ctx: IOStopContext = { reason, send: (payload) => send?.(io.id, payload) };
    try { io.onStop(ctx); n++; } catch (e) { onError?.(io.id, e); }
  }
  return n;
}
