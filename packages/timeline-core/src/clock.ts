import type { OutEvent } from "./types";
import type { Player } from "./engine";

export interface PlayerClockOptions {
  /** Called with the events each advance produced (values, flags, cues) so the app can send them on. */
  onEvents?(events: OutEvent[]): void;
  /** Steps per second (default 60). */
  fps?: number;
  /** A step longer than this (a stalled tab) is cut to it, so the show does not jump (default 0.25 s). */
  maxStep?: number;
  /** Test hooks: the clock in ms and the timer functions. */
  now?(): number; setTimer?(f: () => void, ms: number): unknown; clearTimer?(h: unknown): void;
}
export interface PlayerClock { start(): void; stop(): void; readonly running: boolean }
/** Drives `player.advance(dt)` from real time. The player itself never reads a clock; this is the one place that does. App-neutral: `onEvents` is the app's. */
export function createPlayerClock(player: Player, o: PlayerClockOptions = {}): PlayerClock {
  const now = o.now ?? (() => Date.now()), set = o.setTimer ?? ((f, ms) => setInterval(f, ms)), clear = o.clearTimer ?? ((h) => clearInterval(h as never));
  const ms = Math.max(1, Math.round(1000 / (o.fps ?? 60))), maxStep = o.maxStep ?? 0.25;
  let h: unknown = null, last = 0;
  return {
    get running() { return h !== null; },
    start() { if (h !== null) return; last = now(); h = set(() => { const t = now(), dt = Math.min(maxStep, Math.max(0, (t - last) / 1000)); last = t; const ev = player.advance(dt); if (ev.length) o.onEvents?.(ev); }, ms); },
    stop() { if (h !== null) { clear(h); h = null; } },
  };
}
