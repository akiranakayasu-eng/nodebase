import type { IODef, IOTickContext } from "./registry";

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
