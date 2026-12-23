import type { Composition, Cue, FlagTrack, Hill, Keyframe, OutEvent, Project, ValueTrack } from "./types";
import { materialize } from "./sequence";
import { editComposition, type TimelineEdit } from "./edit";

const EPS = 1e-9;
/** Is this track output? Enabled, and when some track is solo, only the solo ones. */
export const trackActive = (tracks: { enabled: boolean; solo?: boolean }[], tr: { enabled: boolean; solo?: boolean }) => tr.enabled && (!tracks.some((x) => x.solo) || !!tr.solo);
/** Progress (0..1) of a segment at time u (0..1) under its easing. */
function progress(a: Keyframe, u: number): number { return a.interp === "bezier" && a.ease ? easeAt(a.ease, u) : a.interp === "hills" ? hillsAt(a.hills, u) : u; }
export function sampleValue(tr: ValueTrack, t: number): number | undefined {
  const k = tr.keys; if (!k.length) return undefined;
  if (t <= k[0].t) return k[0].v;
  if (t >= k[k.length - 1].t) return k[k.length - 1].v;
  let i = 0; while (k[i + 1].t <= t) i++;
  // Via keys: widen the segment to the non-via keys around it (the first and last key always anchor).
  let lo = i, hi = i + 1; while (lo > 0 && k[lo].via) lo--; while (hi < k.length - 1 && k[hi].via) hi++;
  const a = k[lo], b = k[hi];
  if (hi - lo === 1) { if ((a.interp ?? "linear") === "step" || b.t === a.t) return a.v; return a.v + (b.v - a.v) * progress(a, (t - a.t) / (b.t - a.t)); }
  if ((a.interp ?? "linear") === "step" || b.t === a.t) return k[i].v;
  return throughAt(k, lo, hi, a.t + (b.t - a.t) * progress(a, (t - a.t) / (b.t - a.t)));
}
const BELL = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * x * (10 - 15 * x + 6 * x * x));
/** Progress under speed hills (see Hill): the area under the hills up to u, over the whole area. No hills = one hill over the whole segment. Pure, never decreasing. */
export function hillsAt(hills: readonly Hill[] | undefined, u: number): number {
  if (u <= 0) return 0; if (u >= 1) return 1;
  const hs = (hills ?? []).filter((h) => h.width > 0 && (h.weight ?? 1) > 0 && Number.isFinite(h.at)); if (!hs.length) return BELL(u);
  let got = 0, all = 0;
  for (const h of hs) { const w = h.weight ?? 1, x0 = (0 - h.at) / h.width + 0.5, f0 = BELL(x0), f1 = BELL((1 - h.at) / h.width + 0.5); got += w * (BELL((u - h.at) / h.width + 0.5) - f0); all += w * (f1 - f0); }
  return all > 0 ? Math.min(1, Math.max(0, got / all)) : u;
}
/** The speed (d progress / d u) of hillsAt at u, for drawing the hills. */
export function hillsSpeed(hills: readonly Hill[] | undefined, u: number): number { const e = 1e-4, a = Math.max(0, u - e), b = Math.min(1, u + e); return (hillsAt(hills, b) - hillsAt(hills, a)) / (b - a); }
/** Value at time x on the smooth curve through keys lo..hi (monotone cubic, Fritsch–Carlson: no overshoot beyond the keys). */
function throughAt(k: readonly Keyframe[], lo: number, hi: number, x: number): number {
  const n = hi - lo, h: number[] = [], d: number[] = [];
  for (let j = 0; j < n; j++) { h.push(k[lo + j + 1].t - k[lo + j].t); d.push(h[j] > 0 ? (k[lo + j + 1].v - k[lo + j].v) / h[j] : 0); }
  const m: number[] = [d[0]]; for (let j = 1; j < n; j++) m.push(d[j - 1] * d[j] <= 0 ? 0 : (h[j - 1] + h[j]) * 3 / ((2 * h[j] + h[j - 1]) / d[j - 1] + (h[j] + 2 * h[j - 1]) / d[j])); m.push(d[n - 1]);
  let j = 0; while (j < n - 1 && x >= k[lo + j + 1].t) j++;
  if (h[j] <= 0) return k[lo + j].v;
  const s = Math.min(1, Math.max(0, (x - k[lo + j].t) / h[j])), s2 = s * s, s3 = s2 * s;
  return (2 * s3 - 3 * s2 + 1) * k[lo + j].v + (s3 - 2 * s2 + s) * h[j] * m[j] + (-2 * s3 + 3 * s2) * k[lo + j + 1].v + (s3 - s2) * h[j] * m[j + 1];
}
/** y of a CSS-style cubic-bezier easing at x = u (0..1). Monotone x is solved by Newton with a bisection fallback; pure and deterministic. */
export function easeAt(e: readonly [number, number, number, number], u: number): number {
  const [x1, y1, x2, y2] = e; if (u <= 0) return 0; if (u >= 1) return 1;
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx, cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const X = (s: number) => ((ax * s + bx) * s + cx) * s, Y = (s: number) => ((ay * s + by) * s + cy) * s, dX = (s: number) => (3 * ax * s + 2 * bx) * s + cx;
  let s = u; for (let i = 0; i < 8; i++) { const err = X(s) - u; if (Math.abs(err) < 1e-7) return Y(s); const d = dX(s); if (Math.abs(d) < 1e-6) break; s -= err / d; }
  let lo = 0, hi = 1; s = u; for (let i = 0; i < 40; i++) { const x = X(s); if (Math.abs(x - u) < 1e-7) break; if (x < u) lo = s; else hi = s; s = (lo + hi) / 2; }
  return Y(s);
}
/** Ready-made easings (CSS names). */
export const EASE_PRESETS = { "ease-in": [0.42, 0, 1, 1], "ease-out": [0, 0, 0.58, 1], "ease-in-out": [0.42, 0, 0.58, 1], "ease": [0.25, 0.1, 0.25, 1] } as const satisfies Record<string, readonly [number, number, number, number]>;

interface CueState { passes: number }          // completed passes of a looping region
export interface CompState { at?: string; id: string; time: number; playing: boolean; cueStates: Record<string, CueState>; loopRegion?: { cue: string; from: number; to: number } }
export interface PlayerState { comps: Record<string, CompState>; current: string; cuesEnabled: boolean }

/** Deterministic player. advance() never reads a clock; the caller supplies dt. */
export class Player {
  state: PlayerState;
  constructor(public project: Project) {
    const comps: Record<string, CompState> = {};
    for (const c of project.compositions) comps[c.id] = { id: c.id, time: 0, playing: false, cueStates: {} };
    this.state = { comps, current: project.compositions[0]?.id ?? "", cuesEnabled: true };
  }
  /** Edit a composition (scenes, markers, overlay clips; see TimelineEdit). The playhead stays where it is, within the new length. Returns the new composition. */
  edit(id: string, e: TimelineEdit): Composition {
    const i = this.index(id); if (i < 0) throw new Error("no composition " + id);
    this.project.compositions[i] = editComposition(this.project.compositions[i], e); // in place: the app keeps the same Project object it saves
    const m = this.comp(id), s = this.cs(id); if (s.time > m.duration) s.time = m.duration; return m;
  }
  comp(id: string): Composition { const c = this.project.compositions.find((x) => x.id === id); if (!c) throw new Error("no composition " + id); return materialize(c); }
  private cs(id: string) { return this.state.comps[id]; }
  private sortedCues(c: Composition): Cue[] { return [...c.cues].sort((a, b) => a.t - b.t); }
  private index(id: string) { return this.project.compositions.findIndex((c) => c.id === id); }

  // ---- commands (names mirror the OSC surface: play / pause / stop / goto / cue jumps / comp triggers) ----
  play(id = this.state.current): OutEvent[] { this.state.current = id; const s = this.cs(id); s.playing = true; return [{ type: "transport", comp: id, what: "play" }]; }
  pause(id = this.state.current): OutEvent[] { this.cs(id).playing = false; return [{ type: "transport", comp: id, what: "pause" }]; }
  stop(id = this.state.current): OutEvent[] { const s = this.cs(id); s.playing = false; s.time = 0; s.cueStates = {}; s.loopRegion = undefined; s.at = undefined; return [{ type: "transport", comp: id, what: "stop" }]; }
  stopAll(): OutEvent[] { return this.project.compositions.flatMap((c) => this.stop(c.id)); }
  goto(t: number, id = this.state.current) { const c = this.comp(id), s = this.cs(id); s.time = Math.min(Math.max(0, t), c.duration); s.loopRegion = undefined; s.at = undefined; return this.sampleAll(id); }
  gotoNormalized(p: number, id = this.state.current) { return this.goto(p * this.comp(id).duration, id); }
  setCuesEnabled(on: boolean) { this.state.cuesEnabled = on; if (!on) for (const s of Object.values(this.state.comps)) s.loopRegion = undefined; }
  resetCueStates(id = this.state.current) { this.cs(id).cueStates = {}; this.cs(id).loopRegion = undefined; }
  private cueBy(id: string, key: { index?: number; name?: string }): Cue | undefined {
    const cues = this.sortedCues(this.comp(id));
    return key.index !== undefined ? cues[key.index - 1] : cues.find((c) => c.name === key.name); // index counts from 1
  }
  jumpToCue(key: { index?: number; name?: string }, id = this.state.current): OutEvent[] {
    const c = this.cueBy(id, key); if (!c) return []; const s = this.cs(id);
    s.time = c.t; s.loopRegion = undefined; s.cueStates[c.id] = { passes: 0 }; s.at = c.type === "stop" && c.repeat.mode === "once" ? c.id : undefined; // landing on a plain stop cue then play continues; marker/loop cues trigger
    return this.sampleAll(id);
  }
  playCue(key: { index?: number; name?: string }, id = this.state.current): OutEvent[] { const e = this.jumpToCue(key, id); return [...e, ...this.play(id)]; }
  nextCue(id = this.state.current): OutEvent[] { const s = this.cs(id); const n = this.sortedCues(this.comp(id)).find((c) => c.t > s.time + EPS); s.loopRegion = undefined; return n ? this.jumpToCue({ name: n.name }, id) : []; }
  prevCue(id = this.state.current): OutEvent[] { const s = this.cs(id); const p = [...this.sortedCues(this.comp(id))].reverse().find((c) => c.t < s.time - EPS); s.loopRegion = undefined; return p ? this.jumpToCue({ name: p.name }, id) : this.goto(0, id); }
  triggerComp(id: string): OutEvent[] { for (const c of this.project.compositions) if (c.id !== id) this.cs(c.id).playing = false; this.cs(id).time = 0; this.cs(id).cueStates = {}; this.cs(id).loopRegion = undefined; this.cs(id).at = undefined; return [{ type: "comp", comp: id, what: "started" }, ...this.play(id)]; }
  triggerNextComp(): OutEvent[] { const i = this.index(this.state.current), n = this.project.compositions[i + 1]; return n ? this.triggerComp(n.id) : []; }
  triggerPrevComp(): OutEvent[] { const i = this.index(this.state.current), n = this.project.compositions[i - 1]; return n ? this.triggerComp(n.id) : []; }
  selectComp(id: string) { this.comp(id); this.state.current = id; }

  /** Output values of every enabled track at the composition's current time (used after jumps and scrubbing). */
  sampleAll(id: string): OutEvent[] {
    const c = this.comp(id), t = this.cs(id).time, out: OutEvent[] = [];
    for (const tr of c.tracks) if (tr.kind === "value" && trackActive(c.tracks, tr)) { const v = sampleValue(tr, t); if (v !== undefined) out.push({ type: "value", comp: id, track: tr.id, target: tr.target, value: v }); }
    return out;
  }

  /** Advance every playing composition by dt seconds. */
  advance(dt: number): OutEvent[] {
    const out: OutEvent[] = [];
    for (const src of this.project.compositions) { const s = this.cs(src.id); if (s.playing && dt > 0) this.advanceComp(materialize(src), s, dt, out); }
    return out;
  }

  private emitRange(c: Composition, from: number, to: number, out: OutEvent[], inclusiveFrom: boolean) {
    for (const tr of c.tracks) {
      if (!trackActive(c.tracks, tr) || tr.kind !== "flag") continue;
      for (const f of (tr as FlagTrack).flags) if ((inclusiveFrom ? f.t >= from - EPS : f.t > from + EPS) && f.t <= to + EPS) out.push({ type: "flag", comp: c.id, track: tr.id, target: tr.target, name: f.name, args: f.args ?? [] });
    }
  }
  private emitValues(c: Composition, t: number, out: OutEvent[]) {
    for (const tr of c.tracks) if (tr.kind === "value" && trackActive(c.tracks, tr)) { const v = sampleValue(tr, t); if (v !== undefined) out.push({ type: "value", comp: c.id, track: tr.id, target: tr.target, value: v }); }
  }
  private advanceComp(c: Composition, s: CompState, dt: number, out: OutEvent[]) {
    let left = dt, guard = 0, fresh = true; // fresh: first step after (re)start, so flags exactly at the start time fire
    while (left > EPS && s.playing && guard++ < 10000) {
      const cues = this.state.cuesEnabled ? this.sortedCues(c) : [];
      const end = c.loopRange ? Math.min(c.loopRange[1], c.duration) : c.duration;
      let boundary = end, kind: "end" | "cue" | "loopend" = "end", cue: Cue | undefined;
      if (s.loopRegion) { boundary = s.loopRegion.to; kind = "loopend"; }
      else {
        const q = cues.find((x) => x.t > s.time + EPS || (Math.abs(x.t - s.time) <= EPS && x.id !== s.at));
        if (q && q.t <= end + EPS) { boundary = Math.max(q.t, s.time); kind = "cue"; cue = q; }
      }
      const step = Math.min(left, Math.max(0, boundary - s.time));
      const from = s.time; s.time += step; left -= step;
      if (step > 0) { this.emitRange(c, from, s.time, out, fresh && from <= EPS); this.emitValues(c, s.time, out); }
      fresh = false;
      if (s.time < boundary - EPS) break; // dt used up inside this segment
      if (kind === "cue" && cue) { s.time = boundary; this.reachCue(c, s, cue, cues, out); continue; }
      if (kind === "loopend" && s.loopRegion) {
        const lr = s.loopRegion, q = c.cues.find((x) => x.id === lr.cue)!, st = (s.cueStates[q.id] ??= { passes: 0 });
        st.passes++;
        const more = q.repeat.mode === "infinite" || (q.repeat.mode === "loop" && st.passes < q.repeat.count);
        if (more) { s.time = lr.from; out.push({ type: "cue", comp: c.id, cue: q.id, name: q.name, what: "looped" }); this.emitRange(c, lr.from, lr.from, out, true); this.emitValues(c, s.time, out); }
        else { s.loopRegion = undefined; s.at = q.id; out.push({ type: "cue", comp: c.id, cue: q.id, name: q.name, what: "loop-end" }); if (q.type === "stop") { s.playing = false; out.push({ type: "cue", comp: c.id, cue: q.id, name: q.name, what: "stopped" }); } }
        continue;
      }
      // reached the end of the composition (or the working range)
      if (c.loopRange) { s.time = c.loopRange[0]; s.cueStates = {}; s.at = undefined; this.emitValues(c, s.time, out); continue; }
      s.playing = false; s.cueStates = {}; s.at = undefined; out.push({ type: "comp", comp: c.id, what: "ended" });
      const q = this.project.queue;
      if (q.enabled) {
        const i = this.index(c.id), wrap = i === this.project.compositions.length - 1, n = this.project.compositions[i + 1] ?? (q.loop ? this.project.compositions[0] : undefined);
        if (n) { const ns = this.cs(n.id); ns.time = 0; ns.cueStates = {}; ns.loopRegion = undefined; ns.at = undefined; ns.playing = true; this.state.current = n.id; s.time = 0;
          out.push({ type: "comp", comp: n.id, what: wrap ? "queue-restart" : "queue-next" }); this.emitValues(n, 0, out); }
      }
      break;
    }
  }
  private reachCue(c: Composition, s: CompState, cue: Cue, cues: Cue[], out: OutEvent[]) {
    s.at = cue.id;
    out.push({ type: "cue", comp: c.id, cue: cue.id, name: cue.name, what: "reached" });
    const next = cues.find((q) => q.t > cue.t + EPS), to = next ? next.t : c.duration;
    if (cue.repeat.mode !== "once" && to > cue.t + EPS) {
      const st = (s.cueStates[cue.id] ??= { passes: 0 });
      if (cue.repeat.mode === "infinite" || st.passes < cue.repeat.count) { s.loopRegion = { cue: cue.id, from: cue.t, to }; return; }
    }
    if (cue.type === "stop") { s.playing = false; out.push({ type: "cue", comp: c.id, cue: cue.id, name: cue.name, what: "stopped" }); }
  }
}
