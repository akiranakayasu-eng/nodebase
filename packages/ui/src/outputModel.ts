// 出力の接続先（デバイスやネットワーク）の「状態と設定」の汎用モデル。アプリ名なし。実際の送信はアプリ側が渡す関数で行う。
// A generic model of an output target's status and settings (no app names). The app supplies the function that really sends.
// 既定は安全側: dry-run（実機へ送らない）・送信オフ。 / Safe defaults: dry-run (nothing reaches hardware) and sending off.
export type OutputState = "disconnected" | "connecting" | "sending" | "error";
export interface OutputOption { value: string; label: string }
export interface OutputField {
  id: string; ja: string; en: string; kind: "choice" | "text" | "number";
  /** for "choice": called each time the list opens (e.g. the serial ports found now) */
  options?: () => OutputOption[] | Promise<OutputOption[]>;
  min?: number; max?: number;
  /** hide the field unless this is true (e.g. the destination IP only for unicast) */
  visibleWhen?: (values: Record<string, unknown>) => boolean;
}
export interface OutputStats { sent: number; failed: number; fps: number }
export interface OutputTarget {
  id: string; ja: string; en: string; fields: OutputField[];
  readonly values: Record<string, unknown>; set(id: string, v: unknown): void;
  readonly state: OutputState; readonly error?: string; readonly stats: OutputStats;
  readonly dryRun: boolean; setDryRun(v: boolean): void;
  readonly enabled: boolean; setEnabled(v: boolean): void;
  /** Send all zero and HOLD it: every following frame sends zero instead of the app's values until `releaseZero()` (it used to flip back after one frame, about 33 ms). The app's own safety layer decides whether that is allowed; the panel only asks. */
  zero(): void;
  /** True while all-zero is held. */
  readonly zeroLatched: boolean;
  /** Let the app's values through again. */
  releaseZero(): void;
  subscribe(fn: () => void): () => void;
}
export interface OutputController {
  target: OutputTarget;
  /** One frame. Nothing happens while sending is off; in dry-run the frame is counted but `doSend` is not called. While all-zero is held, the zero function of the options is sent instead of `doSend`. `doSend` returns false (or throws) on failure. */
  frame(doSend: () => boolean | void, nowMs?: number): void;
  setState(s: OutputState, error?: string): void;
}
export interface OutputControllerOptions {
  id: string; ja: string; en: string; fields: OutputField[]; defaults?: Record<string, unknown>;
  zero?: () => void; onZeroLatch?: (v: boolean) => void; onChange?: (id: string, v: unknown) => void; onEnabled?: (v: boolean) => void; onDryRun?: (v: boolean) => void;
}

export function createOutputController(o: OutputControllerOptions): OutputController {
  const values: Record<string, unknown> = { ...(o.defaults ?? {}) };
  let state: OutputState = "disconnected", error: string | undefined, dryRun = true, enabled = false, latched = false;
  const stats: OutputStats = { sent: 0, failed: 0, fps: 0 };
  const stamps: number[] = []; const subs = new Set<() => void>();
  const emit = () => subs.forEach((f) => f());
  const target: OutputTarget = {
    id: o.id, ja: o.ja, en: o.en, fields: o.fields,
    get values() { return values; }, set(id, v) { values[id] = v; o.onChange?.(id, v); emit(); },
    get state() { return state; }, get error() { return error; }, get stats() { return stats; },
    get dryRun() { return dryRun; }, setDryRun(v) { dryRun = v; o.onDryRun?.(v); emit(); },
    get enabled() { return enabled; }, setEnabled(v) { enabled = v; if (!v && state === "sending") state = "disconnected"; o.onEnabled?.(v); emit(); },
    get zeroLatched() { return latched; },
    zero() { latched = true; o.onZeroLatch?.(true); try { o.zero?.(); } catch (e) { error = String((e as Error)?.message ?? e); state = "error"; } emit(); },
    releaseZero() { if (!latched) return; latched = false; o.onZeroLatch?.(false); emit(); },
    subscribe(fn) { subs.add(fn); return () => { subs.delete(fn); }; },
  };
  return {
    target,
    setState(s, e) { state = s; error = s === "error" ? e : undefined; emit(); },
    frame(doSend, nowMs = Date.now()) {
      if (!enabled) return;
      let ok = true;
      if (!dryRun) { try { ok = (latched ? (o.zero ? (o.zero(), true) : true) : doSend() !== false); } catch (e) { ok = false; error = String((e as Error)?.message ?? e); } }
      if (ok) { stats.sent++; if (state !== "sending") { state = "sending"; error = undefined; } } else { stats.failed++; state = "error"; error = error ?? "send failed"; }
      stamps.push(nowMs); while (stamps.length && nowMs - stamps[0] > 1000) stamps.shift();
      stats.fps = stamps.length > 1 ? Math.round(((stamps.length - 1) * 1000) / Math.max(1, nowMs - stamps[0]) * 10) / 10 : 0;
      emit();
    },
  };
}

/** A plain read-only picture of an output target (for a panel that shows "ON / destination / frames" without knowing the controller). */
export interface OutputSnapshot { id: string; state: OutputState; enabled: boolean; dryRun: boolean; zeroLatched: boolean; sent: number; failed: number; fps: number; error?: string; values: Record<string, unknown> }
export function outputSnapshot(t: OutputTarget): OutputSnapshot {
  return { id: t.id, state: t.state, enabled: t.enabled, dryRun: t.dryRun, zeroLatched: t.zeroLatched, sent: t.stats.sent, failed: t.stats.failed, fps: t.stats.fps, error: t.error, values: { ...t.values } };
}
/** Subscribes to every target; `fn` gets the snapshots whenever any changes. Returns the unsubscribe. */
export function watchOutputs(targets: OutputTarget[], fn: (s: OutputSnapshot[]) => void): () => void {
  const emit = () => fn(targets.map(outputSnapshot)); const offs = targets.map((t) => t.subscribe(emit)); emit();
  return () => offs.forEach((o) => o());
}
