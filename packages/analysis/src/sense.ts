// Pure helpers for live inputs (music and camera): band levels from a spectrum, a beat detector, and frame-difference motion. No DOM, no app names.
// The browser parts (microphone, camera) live in the ui package and call these.

/** Levels 0..1 for `n` log-spaced bands between loHz and hiHz. `mag` is a spectrum with values 0..1 (bin i = i * sampleRate / fftSize Hz; length fftSize / 2). */
export function bandsFromSpectrum(mag: ArrayLike<number>, sampleRate: number, n = 8, loHz = 40, hiHz = 12000): number[] {
  const bins = mag.length, binHz = sampleRate / (2 * bins), out: number[] = [];
  hiHz = Math.min(hiHz, sampleRate / 2 - binHz);
  for (let b = 0; b < n; b++) {
    const f0 = loHz * Math.pow(hiHz / loHz, b / n), f1 = loHz * Math.pow(hiHz / loHz, (b + 1) / n);
    const i0 = Math.max(0, Math.floor(f0 / binHz)), i1 = Math.max(i0 + 1, Math.min(bins, Math.ceil(f1 / binHz)));
    let s = 0; for (let i = i0; i < i1; i++) s += mag[i]; out.push(Math.max(0, Math.min(1, s / (i1 - i0))));
  }
  return out;
}

export interface BeatOptions { /** how many seconds of energy history the threshold is built from */ historySec?: number; /** 0.25 = at most 4 beats a second */ minGapSec?: number; /** higher = more beats (default 1) */ sensitivity?: number }
/**
 * Beat detector on an energy signal (for example the low bands): a beat is a frame whose energy stands out from the recent mean by more than a
 * threshold in standard deviations, with a minimum gap. `bpm` is the median of the last inter-beat intervals folded into 70..180 BPM (0 until 3 beats).
 */
export class BeatDetector {
  private hist: number[] = []; private times: number[] = []; private last = -1e9; private beats: number[] = []; sensitivity: number;
  private historySec: number; private minGap: number;
  constructor(o: BeatOptions = {}) { this.historySec = o.historySec ?? 1.5; this.minGap = o.minGapSec ?? 0.25; this.sensitivity = o.sensitivity ?? 1; }
  /** Feed one frame (energy 0..1, time in seconds). Returns true on a beat. */
  push(energy: number, t: number): boolean {
    this.hist.push(energy); this.times.push(t); while (this.times.length > 2 && t - this.times[0] > this.historySec) { this.hist.shift(); this.times.shift(); }
    const n = this.hist.length; if (n < 8) return false;
    let m = 0; for (const v of this.hist) m += v; m /= n; let s2 = 0; for (const v of this.hist) s2 += (v - m) * (v - m); const sd = Math.sqrt(s2 / n);
    const c = 1.2 / Math.max(0.1, this.sensitivity), hit = energy > m + c * sd && energy > m * 1.15 + 0.02 && t - this.last >= this.minGap;
    if (hit) { this.last = t; this.beats.push(t); if (this.beats.length > 10) this.beats.shift(); }
    return hit;
  }
  get bpm(): number {
    if (this.beats.length < 4) return 0; const iv: number[] = []; for (let i = 1; i < this.beats.length; i++) iv.push(this.beats[i] - this.beats[i - 1]);
    iv.sort((a, b) => a - b); let b = 60 / iv[Math.floor(iv.length / 2)]; while (b > 180) b /= 2; while (b < 70) b *= 2; return b;
  }
  reset(): void { this.hist = []; this.times = []; this.beats = []; this.last = -1e9; }
}

export interface Motion { /** 0..1, how much of the picture changed (times the gain) */ amount: number; /** centre of the change, 0..1 (0.5, 0.5 when nothing moved) */ x: number; y: number; /** change per cell of a gw × gh grid, 0..1 */ grid: number[] }
/** Frame difference of two grey pictures (0..255, row by row): pixels whose change exceeds `threshold` count as moving. */
export function motionBetween(prev: ArrayLike<number> | null, cur: ArrayLike<number>, w: number, h: number, opts: { threshold?: number; gain?: number; gw?: number; gh?: number } = {}): Motion {
  const th = opts.threshold ?? 24, gain = opts.gain ?? 4, gw = opts.gw ?? 4, gh = opts.gh ?? 4; const grid = new Array(gw * gh).fill(0), cells = new Array(gw * gh).fill(0);
  if (!prev || prev.length !== cur.length) return { amount: 0, x: 0.5, y: 0.5, grid };
  let n = 0, sx = 0, sy = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, gi = Math.min(gh - 1, Math.floor((y / h) * gh)) * gw + Math.min(gw - 1, Math.floor((x / w) * gw)); cells[gi]++; if (Math.abs(cur[i] - prev[i]) > th) { n++; sx += x; sy += y; grid[gi]++; } }
  for (let i = 0; i < grid.length; i++) grid[i] = cells[i] ? Math.min(1, (grid[i] / cells[i]) * gain) : 0;
  return { amount: Math.min(1, (n / (w * h)) * gain), x: n ? sx / n / (w - 1) : 0.5, y: n ? sy / n / (h - 1) : 0.5, grid };
}
