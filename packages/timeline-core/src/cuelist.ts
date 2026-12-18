// Cue list (theatre style): an ordered list of cues. Go moves to the next cue; each cue has a fade time, an optional delay and an optional Follow
// (go on by itself some seconds after the fade is done). Pure and time-driven: the host calls advance(dt). A cue's content is an opaque `ref`
// (a Look of the app); the app gives `resolve(ref)` -> values. Keys a cue does not mention keep their value (tracking). No app names.
export type Values = Record<string, number>;
export interface CueItem { id: string; name: string; ref: string; /** seconds to fade to this cue (0 = at once) */ fade: number; /** seconds to wait before the fade starts */ delay?: number; /** null/undefined = wait for Go; number = go on this many seconds after the fade is done */ follow?: number | null }
export interface CueListState { current: number; /** 0..1 progress of the running fade (1 = done) */ progress: number; waiting: boolean }

export class CueListPlayer {
  private cur = -1; private from: Values = {}; private to: Values = {}; private out: Values = {};
  private t = 0; private fadeStart = 0; private fadeEnd = 0; private doneAt = 0; private followed = false;
  constructor(public cues: CueItem[], private resolve: (ref: string) => Values) {}
  get index(): number { return this.cur; }
  get currentCue(): CueItem | undefined { return this.cues[this.cur]; }
  /** The values now (fade in progress included). */
  values(): Values { return { ...this.out }; }
  state(): CueListState { const c = this.cues[this.cur]; const d = this.fadeEnd - this.fadeStart; return { current: this.cur, progress: !c ? 1 : d <= 0 || this.t >= this.fadeEnd ? 1 : Math.max(0, Math.min(1, (this.t - this.fadeStart) / d)), waiting: !!c && this.t < this.fadeStart }; }
  /** Go to the next cue (does nothing at the end). Returns the new index. */
  go(): number { return this.goto(this.cur + 1); }
  back(): number { return this.goto(Math.max(0, this.cur - 1)); }
  /** Jump to a cue by index. The fade starts from what is on output now. */
  goto(i: number): number {
    if (i < 0 || i >= this.cues.length) return this.cur;
    const c = this.cues[i]; this.cur = i; this.from = { ...this.out }; this.to = this.resolve(c.ref);
    this.fadeStart = this.t + Math.max(0, c.delay ?? 0); this.fadeEnd = this.fadeStart + Math.max(0, c.fade); this.doneAt = this.fadeEnd; this.followed = false;
    this.apply(); return i;
  }
  /** Go back to nothing selected (output keeps its values). */
  reset(): void { this.cur = -1; this.followed = true; }
  /** Move time on by dt seconds: runs the fade and the Follow. Several cues may pass in one call when fades are 0. */
  advance(dt: number): void {
    this.t += Math.max(0, dt); this.apply();
    for (let guard = 0; guard < this.cues.length + 1; guard++) {
      const c = this.cues[this.cur]; if (!c || this.followed || c.follow == null) break;
      if (this.t + 1e-9 >= this.doneAt + Math.max(0, c.follow) && this.cur + 1 < this.cues.length) { this.followed = true; this.go(); } else break;
    }
  }
  private apply(): void {
    const c = this.cues[this.cur]; if (!c) return; const d = this.fadeEnd - this.fadeStart;
    const k = this.t < this.fadeStart ? 0 : d <= 0 || this.t >= this.fadeEnd ? 1 : (this.t - this.fadeStart) / d;
    const o: Values = { ...this.from }; for (const key of Object.keys(this.to)) { const a = this.from[key] ?? 0, b = this.to[key]; o[key] = a + (b - a) * k; } this.out = o;
  }
}
