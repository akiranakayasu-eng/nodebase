// Choreo Scope app state: the takes on the table, the playhead, the sensor / room settings. A tiny external store (subscribe / version), no UI.
import { makeTake, takeFromJsonl, type Take } from "./take";
import { walkingTake } from "./synth";
import type { CameraPose, Room } from "./venue";

export interface ChoreoState { takes: Take[]; /** seconds */ cursor: number; cam: CameraPose; /** undefined = room unknown: no wall values */ room: Room | undefined; error: string }
/** Settings key in the saved file: the base keeps `app.<appId>` without reading it. */
export const APP_ID = "choreo";
const state: ChoreoState = { takes: [], cursor: 0, cam: { pos: [0, 0, 0], yaw: 0, pitch: 0 }, room: undefined, error: "" };
let ver = 0; const subs = new Set<() => void>(); const emit = () => { ver++; subs.forEach((f) => f()); };
export const choreoState = (): ChoreoState => state;
export const choreoVersion = (): number => ver;
export const subscribeChoreo = (f: () => void): (() => void) => { subs.add(f); return () => { subs.delete(f); }; };

export function setCursor(t: number): void { state.cursor = Math.max(0, t); emit(); }
export function setRoom(room: Room | undefined): void { state.room = room; recompute(); }
export function setCamera(cam: CameraPose): void { state.cam = cam; recompute(); }
const sources = new Map<string, string>(); // take name -> its JSONL text, so a room change can recompute
function recompute(): void { state.takes = state.takes.map((t) => { if (t.origin === "synthetic") return t; /* synthetic takes carry their own room */ const src = sources.get(t.name); return src ? takeFromJsonl(t.name, src, state.cam, state.room) : { ...t, room: state.room }; }); emit(); }
export function addJsonlTake(name: string, text: string): void {
  try { const t = takeFromJsonl(name, text, state.cam, state.room); if (!t.t.length) { state.error = "Empty recording"; emit(); return; } sources.set(name, text); state.takes = [...state.takes.filter((x) => x.name !== name), t]; state.error = ""; } catch (e) { state.error = String((e as Error).message ?? e); }
  emit();
}
/** A synthetic walking take for trying the screen. Always marked "synthetic". */
export function addSyntheticTake(): void {
  const room = state.room ?? { x: [0, 6] as [number, number], z: [0, 10] as [number, number], height: 3.6 };
  const k = state.takes.filter((x) => x.origin === "synthetic").length % 4; // up to 4 different synthetic paths, to try the overlay
  const t = makeTake(`synthetic walk ${k + 1}`, walkingTake(1 + k, 2, 5 - k, 8 - k, 6 + k, 30, [3, 5]), room, "synthetic"); state.takes = [...state.takes.filter((x) => x.name !== t.name), t]; state.error = ""; emit();
}
export function clearTakes(): void { state.takes = []; sources.clear(); state.cursor = 0; state.error = ""; emit(); }
export const duration = (): number => state.takes.reduce((m, t) => Math.max(m, t.t[t.t.length - 1] ?? 0), 0);
/** Value of a trace at time t (nearest frame at or before t; NaN before the start / after the end). */
export function valueAt(take: Take, key: string, t: number): number {
  const ts = take.t, v = take.traces[key]; if (!v || !ts.length || t < ts[0] || t > ts[ts.length - 1] + 1e-9) return Number.NaN;
  let lo = 0, hi = ts.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (ts[m] <= t) lo = m; else hi = m - 1; } return v[lo];
}
