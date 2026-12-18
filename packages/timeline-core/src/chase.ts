// Chase (beat style): a few steps that advance with the beat, not with a clock time. BPM can be set, tapped, or driven by external beats.
// Pure: the host calls advance(dt) (seconds) or beat() (a pulse from outside, e.g. an audio beat). A step's content is an opaque `ref`.
import type { Values } from "./cuelist";
export interface ChaseStep { ref: string }
export interface ChaseOptions { bpm?: number; /** steps per beat (1 = one step each beat, 2 = twice a beat) */ perBeat?: number; /** 0 = hard cut, 1 = fade over the whole step */ crossfade?: number }

export class Chase {
  bpm: number; perBeat: number; crossfade: number; running = false; private pos = 0; private taps: number[] = [];
  constructor(public steps: ChaseStep[], private resolve: (ref: string) => Values, o: ChaseOptions = {}) { this.bpm = clampBpm(o.bpm ?? 120); this.perBeat = o.perBeat ?? 1; this.crossfade = o.crossfade ?? 0; }
  start(): void { this.running = true; } stop(): void { this.running = false; } reset(): void { this.pos = 0; }
  /** Index of the step now, and 0..1 position inside it. */
  state(): { step: number; phase: number } { const n = this.steps.length; if (!n) return { step: 0, phase: 0 }; const p = ((this.pos % n) + n) % n; return { step: Math.floor(p), phase: p - Math.floor(p) }; }
  setBpm(b: number): void { this.bpm = clampBpm(b); }
  /** Tap tempo: call on each tap with a time in seconds. Uses the last 4 intervals; a gap over 2 s starts again. Returns the BPM or null (needs 2 taps). */
  tap(now: number): number | null {
    if (this.taps.length && now - this.taps[this.taps.length - 1] > 2) this.taps = [];
    this.taps.push(now); if (this.taps.length > 5) this.taps.shift(); if (this.taps.length < 2) return null;
    const iv = (this.taps[this.taps.length - 1] - this.taps[0]) / (this.taps.length - 1); this.setBpm(60 / iv); return this.bpm;
  }
  /** Time passes (internal clock). */
  advance(dt: number): void { if (this.running) this.pos += (dt * this.bpm / 60) * this.perBeat; }
  /** An outside beat pulse: move to the start of the next step (keeps in time with a live source). */
  beat(): void { if (this.running) this.pos = Math.floor(this.pos / this.perBeat + 1e-9) * this.perBeat + this.perBeat; }
  /** The values now: the step's look, blended toward the next one over the last `crossfade` part of the step. */
  values(): Values {
    const n = this.steps.length; if (!n) return {}; const { step, phase } = this.state(); const cur = this.resolve(this.steps[step].ref);
    if (this.crossfade <= 0 || n < 2) return { ...cur };
    const k = Math.max(0, Math.min(1, (phase - (1 - this.crossfade)) / this.crossfade)); if (k <= 0) return { ...cur };
    const nx = this.resolve(this.steps[(step + 1) % n].ref); const o: Values = { ...cur }; for (const key of Object.keys(nx)) { const a = cur[key] ?? 0; o[key] = a + (nx[key] - a) * k; } return o;
  }
}
const clampBpm = (b: number) => Math.max(20, Math.min(300, b));
