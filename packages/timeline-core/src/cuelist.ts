// Cue list (theatre style): an ordered list of cues. Go moves to the next cue; each cue has a fade time, an optional delay and an optional Follow
// (go on by itself some seconds after the fade is done). Pure and time-driven: the host calls advance(dt). A cue's content is an opaque `ref`
// (a Look of the app); the app gives `resolve(ref)` -> values. Keys a cue does not mention keep their value (tracking). No app names.
export type Values = Record<string, number>;
export interface CueItem { id: string; name: string; /** cue number shown to the operator (12, 12.5 …). Unnumbered cues count as position + 1. */ num?: number; ref: string; /** seconds to fade to this cue (0 = at once). With `fadeDown` set this is the fade of values going UP (Fade Up). */ fade: number; /** seconds to wait before the fade starts (Delay Up when `delayDown` is set) */ delay?: number; /** Fade Down: seconds for values going DOWN. Unset = same as `fade`. */ fadeDown?: number; /** Delay Down: seconds to wait before values going down start to fade. Unset = same as `delay`. */ delayDown?: number; /** rehearsal note of the cue (free text, not used by the player) */ note?: string; /** null/undefined = wait for Go; number = go on this many seconds after the fade is done */ follow?: number | null; /** what this cue calls when its fade starts: an app-defined target, for the timeline link a composition id (see linkCueListToTimeline) */ call?: string }
/** The number a cue is shown and addressed by (Go To Cue): its own `num`, or its position + 1. */
export const cueNumber = (cues: CueItem[], i: number): number => cues[i]?.num ?? i + 1;
/** Give every cue without a number its current number (position + 1), in place. Numbers are fixed once given: after this, inserting, duplicating, moving or removing a cue never renumbers the others (so Go To Cue targets never move). Returns how many were fixed. */
export function freezeCueNumbers(cues: CueItem[]): number { let n = 0; cues.forEach((c, i) => { if (c.num === undefined) { c.num = i + 1; n++; } }); return n; }
/** Text of a cue number without trailing zeros (12, 12.5). */
export const cueNumberLabel = (n: number): string => String(Number(n.toFixed(6)));
/** The number for a cue inserted after position `after` (-1 = at the top): a whole number when there is room, otherwise one in between (12 and 13 -> 12.5; 12 and 12.5 -> 12.3, the shortest number that fits). */
export function nextCueNumber(cues: CueItem[], after: number): number {
  const prev = after < 0 ? 0 : cueNumber(cues, after);
  if (after + 1 >= cues.length) return Math.floor(prev + 1e-9) + 1;
  const next = cueNumber(cues, after + 1); if (next - prev > 1 + 1e-9) return Math.floor(prev + 1e-9) + 1;
  for (let d = 1; d <= 6; d++) { const v = Number(((prev + next) / 2).toFixed(d)); if (v > prev + 1e-9 && v < next - 1e-9) return v; }
  return (prev + next) / 2;
}
/** Index of the cue with this number, or -1. */
export const findCueByNumber = (cues: CueItem[], n: number): number => cues.findIndex((_, i) => Math.abs(cueNumber(cues, i) - n) < 1e-9);
export interface CueListState { current: number; /** 0..1 progress of the running fade (1 = done) */ progress: number; waiting: boolean; /** seconds until the fade is done, delay included (0 = done) */ left: number }

export class CueListPlayer {
  /** The current cue is held by its id, so adding or removing cues elsewhere in the list never moves "where we are". */
  private curId: string | null = null; private lastIdx = -1;
  private from: Values = {}; private to: Values = {}; private out: Values = {};
  private called = true; /** Called once when a cue's fade starts (after its delay) and the cue has a `call`. */ onCall?: (call: string, cue: CueItem, index: number) => void;
  private t = 0; private fadeStart = 0; private fadeEnd = 0; private doneAt = 0; private followed = false;
  /** Up / Down timing of the running cue: start time and length of the fade for values going up and down. */
  private up = { s: 0, d: 0 }; private dn = { s: 0, d: 0 };
  constructor(public cues: CueItem[], private resolve: (ref: string) => Values) {}
  /** Index of the current cue now (-1 = none, or the current cue was removed). */
  get index(): number { if (this.curId == null) return -1; const i = this.cues.findIndex((c) => c.id === this.curId); if (i >= 0) this.lastIdx = i; return i; }
  get currentCue(): CueItem | undefined { return this.cues[this.index]; }
  /** Where Go lands: after the current cue; if the current cue was removed, the cue that now sits in its place. */
  private nextIndex(): number { const i = this.index; return i >= 0 ? i + 1 : this.curId == null ? 0 : this.lastIdx; }
  /** The values now (fade in progress included). */
  values(): Values { return { ...this.out }; }
  state(): CueListState { const cur = this.index, c = this.cues[cur]; const d = this.fadeEnd - this.fadeStart; return { current: cur, progress: !c ? 1 : d <= 0 || this.t >= this.fadeEnd ? 1 : Math.max(0, Math.min(1, (this.t - this.fadeStart) / d)), waiting: !!c && this.t < this.fadeStart, left: !c ? 0 : Math.max(0, this.fadeEnd - this.t) }; }
  /** Go to the next cue (does nothing at the end). Returns the new index. */
  go(): number { return this.goto(this.nextIndex()); }
  /** Back one cue. The cue we land on does NOT follow on by itself (a Back must stay where it was put). */
  back(): number { const i = this.index, to = Math.max(0, (i >= 0 ? i : this.curId == null ? 0 : this.lastIdx) - 1); return this.goto(to, { follow: false }); }
  /** Jump to a cue by index. The fade starts from what is on output now. `follow: false` lands without arming the cue's Follow. */
  goto(i: number, o: { follow?: boolean } = {}): number {
    if (i < 0 || i >= this.cues.length) return this.index;
    const c = this.cues[i]; this.curId = c.id; this.lastIdx = i; this.from = { ...this.out }; this.to = this.resolve(c.ref);
    const dUp = Math.max(0, c.delay ?? 0), fUp = Math.max(0, c.fade), dDn = Math.max(0, c.delayDown ?? c.delay ?? 0), fDn = Math.max(0, c.fadeDown ?? c.fade);
    this.up = { s: this.t + dUp, d: fUp }; this.dn = { s: this.t + dDn, d: fDn };
    this.fadeStart = this.t + Math.min(dUp, dDn); this.fadeEnd = this.t + Math.max(dUp + fUp, dDn + fDn); this.doneAt = this.fadeEnd; this.followed = o.follow === false; this.called = !c.call;
    this.apply(); this.fire(); return i;
  }
  /** Go To Cue: jump to the cue with this number (12, 12.5 …). Returns its index, or -1 (and nothing happens) when there is no such cue. */
  gotoNumber(n: number): number { const i = findCueByNumber(this.cues, n); return i < 0 ? -1 : this.goto(i); }
  /** Stop the running fade where it is and cancel any Follow (what a "Stop all" does to the list). Output keeps its values. */
  stop(): void { const c = this.currentCue; this.followed = true; if (c) { this.from = { ...this.out }; this.to = { ...this.out }; this.fadeStart = this.fadeEnd = this.doneAt = this.t; this.up = this.dn = { s: this.t, d: 0 }; this.called = true; } }
  /** Go back to nothing selected (output keeps its values). */
  reset(): void { this.curId = null; this.lastIdx = -1; this.followed = true; }
  /** Move time on by dt seconds: runs the fade and the Follow. Several cues may pass in one call when fades are 0. */
  advance(dt: number): void {
    this.t += Math.max(0, dt); this.apply(); this.fire();
    for (let guard = 0; guard < this.cues.length + 1; guard++) {
      const cur = this.index, c = this.cues[cur]; if (!c || this.followed || c.follow == null) break;
      if (this.t + 1e-9 >= this.doneAt + Math.max(0, c.follow) && cur + 1 < this.cues.length) { this.followed = true; this.go(); } else break;
    }
  }
  private fire(): void { const cur = this.index, c = this.cues[cur]; if (!c || this.called || this.t < this.fadeStart) return; this.called = true; if (c.call) this.onCall?.(c.call, c, cur); }
  private apply(): void {
    const c = this.currentCue; if (!c) return;
    const k = (f: { s: number; d: number }) => this.t < f.s ? 0 : f.d <= 0 || this.t >= f.s + f.d ? 1 : (this.t - f.s) / f.d;
    const ku = k(this.up), kd = k(this.dn);
    const o: Values = { ...this.from }; for (const key of Object.keys(this.to)) { const a = this.from[key] ?? 0, b = this.to[key], kk = b >= a ? ku : kd; o[key] = a + (b - a) * kk; } this.out = o;
  }
}

/** Cue list -> timeline: when a cue with `call` starts, start that composition on the timeline player. Returns what the timeline emitted (for the output). No app names: `call` is a composition id. */
export function linkCueListToTimeline(list: CueListPlayer, trigger: (compId: string) => OutEventLike[], emit: (events: OutEventLike[]) => void): void {
  list.onCall = (call) => emit(trigger(call));
}
/** Timeline -> cue list: a marker reached on the timeline whose name starts with `prefix` (default "Go") makes the cue list Go. Pass the events a timeline step returned. Returns how many Go were done. */
export function goOnMarkers(list: CueListPlayer, events: OutEventLike[], prefix = "Go"): number {
  let n = 0; for (const e of events) if (e.type === "cue" && e.what === "reached" && typeof e.name === "string" && e.name.toLowerCase().startsWith(prefix.toLowerCase())) { list.go(); n++; } return n;
}
/** The part of the timeline's OutEvent these helpers read (the full type is in ./types). */
export interface OutEventLike { type: string; what?: string; name?: string }
