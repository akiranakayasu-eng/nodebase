// Music analysis as plain numbers: one set of features (level, bass, three bands + 8 bands, onset, beat, tempo, build-up) that comes
// either from a whole song file (analyzeMusic + musicFrameAt) or from a live spectrum (LiveMusic). Pure: no DOM, no device, no app names.
// Everything is 0..1 except bpm; events (onset, beat) are 0/1 pulses that last a short gate.
import { fft } from "./fft";
import { BeatDetector, bandsFromSpectrum } from "./sense";

export const MUSIC_BANDS = 8;
export interface MusicFeatures {
  /** loudness 0..1 */ level: number;
  /** 20–150 Hz, 0..1 */ bass: number;
  /** mean of bands 0–1 / 2–4 / 5–7 */ low: number; mid: number; high: number;
  /** 8 log-spaced bands 40 Hz–12 kHz, low to high */ bands: number[];
  /** 1 for a short moment on each note start (drum hit), 0 otherwise */ onset: number;
  /** strength of the latest onset, 0..1 (fades out) */ onsetStrength: number;
  /** 1 for the first part of each beat */ beat: number;
  /** 0..1 position inside the current beat */ phase: number;
  /** beats per minute, 0 = no clear beat yet */ bpm: number;
  /** build-up: how intense the music is over the last few seconds, 0..1 (rises into a chorus, falls in a break) */ intensity: number;
}
export const NO_MUSIC: MusicFeatures = { level: 0, bass: 0, low: 0, mid: 0, high: 0, bands: new Array(MUSIC_BANDS).fill(0), onset: 0, onsetStrength: 0, beat: 0, phase: 0, bpm: 0, intensity: 0 };
const clamp01 = (v: number) => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
const avg = (b: ArrayLike<number>, i0: number, i1: number) => { let s = 0; for (let i = i0; i <= i1; i++) s += b[i]; return s / (i1 - i0 + 1); };
/** low / mid / high from the 8 bands (the same split for a song and for the microphone). */
export const splitBands = (b: ArrayLike<number>): { low: number; mid: number; high: number } => ({ low: avg(b, 0, 1), mid: avg(b, 2, 4), high: avg(b, 5, 7) });

// ---------------- whole file ----------------
export interface MusicAnalysis {
  /** seconds per frame */ hop: number; duration: number;
  level: Float32Array; bass: Float32Array; bands: Float32Array[]; intensity: Float32Array;
  /** onset times (s) and strengths 0..1 */ onsetTimes: number[]; onsetStrengths: number[];
  bpm: number; /** beat times (s) */ beats: number[];
}
const FRAME = 1024, HOP = 512;
/** Value that 98 % of the frames stay under, so one spike does not flatten the rest; the song is scaled to 0..1 against it. */
function norm(a: Float32Array): Float32Array {
  const s = Float32Array.from(a).sort(), top = s[Math.floor((s.length - 1) * 0.98)] || s[s.length - 1] || 0;
  return top <= 1e-9 ? new Float32Array(a.length) : a.map((v) => Math.min(1, v / top));
}
function boxMean(a: ArrayLike<number>, half: number): Float32Array {
  const n = a.length, pre = new Float64Array(n + 1); for (let i = 0; i < n; i++) pre[i + 1] = pre[i] + a[i];
  return Float32Array.from({ length: n }, (_, i) => { const lo = Math.max(0, i - half), hi = Math.min(n, i + half + 1); return (pre[hi] - pre[lo]) / (hi - lo); });
}

/** Analyse a whole mono signal (-1..1). Takes about a second for a five-minute song. */
export function analyzeMusic(pcm: ArrayLike<number>, sampleRate: number): MusicAnalysis {
  const n = Math.max(0, Math.floor((pcm.length - FRAME) / HOP) + 1), hop = HOP / sampleRate, bins = FRAME / 2;
  const level = new Float32Array(n), bass = new Float32Array(n), bands = Array.from({ length: MUSIC_BANDS }, () => new Float32Array(n)), flux = new Float32Array(n);
  const win = Float64Array.from({ length: FRAME }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / FRAME));
  const re = new Float64Array(FRAME), im = new Float64Array(FRAME), mag = new Float32Array(bins), prev = new Float32Array(bins);
  for (let f = 0; f < n; f++) {
    let e = 0; for (let i = 0; i < FRAME; i++) { const x = pcm[f * HOP + i] || 0; e += x * x; re[i] = x * win[i]; im[i] = 0; }
    level[f] = Math.sqrt(e / FRAME); fft(re, im);
    let fl = 0; for (let k = 0; k < bins; k++) { const m = Math.sqrt(Math.hypot(re[k], im[k]) / FRAME * 4); mag[k] = m; const d = Math.log1p(40 * m) - Math.log1p(40 * prev[k]); if (f && d > 0) fl += d; prev[k] = m; }
    flux[f] = fl;
    const b = bandsFromSpectrum(mag, sampleRate, MUSIC_BANDS); for (let j = 0; j < MUSIC_BANDS; j++) bands[j][f] = b[j];
    bass[f] = bandsFromSpectrum(mag, sampleRate, 1, 20, 150)[0];
  }
  const lv = norm(level), bs = norm(bass), bd = bands.map(norm), fx = norm(flux);
  // onsets: peaks of the flux over a moving mean (0.4 s), at least 80 ms apart
  const onsetTimes: number[] = [], onsetStrengths: number[] = [], mean = boxMean(fx, Math.max(1, Math.round(0.2 / hop))), gap = Math.max(1, Math.round(0.08 / hop));
  let last = -1e9; for (let i = 1; i < n - 1; i++) if (fx[i] >= fx[i - 1] && fx[i] > fx[i + 1] && fx[i] > mean[i] * 1.6 + 0.05 && i - last >= gap) { onsetTimes.push(i * hop); onsetStrengths.push(Math.min(1, fx[i])); last = i; }
  const { bpm, beats } = findBeats(fx, hop);
  // build-up: loudness, bass and onset density over about 4 seconds, scaled to the song (5 %..98 %)
  const half = Math.max(1, Math.round(2 / hop)), dens = new Float32Array(n); for (const t of onsetTimes) dens[Math.min(n - 1, Math.round(t / hop))] = 1;
  const slow = boxMean(lv, half), slowB = boxMean(bs, half), slowD = boxMean(dens, half), raw = Float32Array.from({ length: n }, (_, i) => 0.5 * slow[i] + 0.2 * slowB[i] + 0.3 * Math.min(1, slowD[i] * 12));
  const sorted = Float32Array.from(raw).sort(), lo = sorted[Math.floor((n - 1) * 0.05)] ?? 0, hi = sorted[Math.floor((n - 1) * 0.98)] ?? 0;
  const intensity = hi - lo > 1e-6 ? raw.map((v) => clamp01((v - lo) / (hi - lo))) : new Float32Array(n);
  return { hop, duration: pcm.length / sampleRate, level: lv, bass: bs, bands: bd, intensity, onsetTimes, onsetStrengths, bpm, beats };
}

/** Tempo = the strongest repetition of the onset curve in 60..200 bpm (leaning to ~120 against half / double), beat grid = best fit of that period to the onsets. */
function findBeats(on: Float32Array, hop: number): { bpm: number; beats: number[] } {
  const n = on.length, wide = on.map((v, i) => v + 0.6 * ((on[i - 1] ?? 0) + (on[i + 1] ?? 0)) + 0.2 * ((on[i - 2] ?? 0) + (on[i + 2] ?? 0)));
  const mean = wide.reduce((a, b) => a + b, 0) / (n || 1), d = wide.map((v) => v - mean);
  const ac = (lag: number) => { let s = 0; for (let i = 0; i + lag < n; i++) s += d[i] * d[i + lag]; return s / (n - lag); };
  const zero = n ? ac(0) : 0, lo = Math.max(1, Math.floor(60 / 200 / hop)), hi = Math.ceil(60 / 60 / hop);
  if (zero <= 1e-9 || n < hi * 3) return { bpm: 0, beats: [] };
  let best = 0, bestLag = 0;
  for (let lag = lo; lag <= hi; lag++) { const v = ac(lag) + 0.5 * ac(lag * 2), w = Math.exp(-0.5 * (Math.log2(60 / (lag * hop) / 120) / 0.9) ** 2); if (v * w > best) { best = v * w; bestLag = lag; } }
  if (!bestLag || best / zero < 0.1) return { bpm: 0, beats: [] };
  const at = (t: number) => { const i = Math.round(t); return i >= 0 && i < n ? Math.max(on[i], on[i - 1] ?? 0, on[i + 1] ?? 0) : 0; };
  let per = bestLag, phase = 0, score = -1;
  for (let p = bestLag - 1; p <= bestLag + 1; p += 0.02) for (let ph = 0; ph < p; ph++) { let s = 0, c = 0; for (let t = ph; t < n; t += p) { s += at(t); c++; } if (s / c > score) { score = s / c; per = p; phase = ph; } }
  const beats: number[] = []; for (let t = phase; t < n; t += per) beats.push(t * hop);
  return { bpm: Math.round((60 / (per * hop)) * 10) / 10, beats };
}

export interface FrameOptions { /** how long `beat` stays 1, as a share of a beat (default 0.25) */ beatGate?: number; /** how long `onset` stays 1, seconds (default 0.08) */ onsetGate?: number }
const lastBefore = (a: number[], t: number) => { let lo = 0, hi = a.length; while (hi > lo) { const m = (lo + hi) >> 1; if (a[m] <= t + 1e-9) lo = m + 1; else hi = m; } return lo - 1; };
/** The features at time t of a song. Outside the song: all zero. */
export function musicFrameAt(a: MusicAnalysis, t: number, o: FrameOptions = {}): MusicFeatures {
  if (!(t >= 0) || t >= a.duration || !a.level.length) return NO_MUSIC;
  const i = Math.min(a.level.length - 1, Math.floor(t / a.hop)), bands = a.bands.map((b) => b[i] ?? 0), s = splitBands(bands);
  const bi = lastBefore(a.beats, t), per = a.bpm ? 60 / a.bpm : 0, phase = bi >= 0 && per ? Math.min(0.999999, (t - a.beats[bi]) / per) : 0;
  const oi = lastBefore(a.onsetTimes, t), age = oi >= 0 ? t - a.onsetTimes[oi] : Infinity, og = o.onsetGate ?? 0.08;
  return { level: a.level[i] ?? 0, bass: a.bass[i] ?? 0, ...s, bands, onset: age < og ? 1 : 0, onsetStrength: age < 0.4 ? a.onsetStrengths[oi] * (1 - age / 0.4) : 0,
    beat: bi >= 0 && per && phase < (o.beatGate ?? 0.25) ? 1 : 0, phase, bpm: a.bpm, intensity: a.intensity[i] ?? 0 };
}

// ---------------- live input ----------------
export interface LiveMusicOptions { /** higher = more beats and onsets (default 1) */ sensitivity?: number }
/**
 * The same features from a live spectrum: feed one frame at a time (magnitudes 0..1, bin k = k * sampleRate / (2 * length) Hz; the loudness 0..1; the time in seconds).
 * Onsets and beats are pulses of 0.12 s; `intensity` follows the loudness over a few seconds against the loudest recent level.
 */
export class LiveMusic {
  sensitivity: number; private beat = new BeatDetector(); private prev: Float32Array | null = null; private fluxAvg = 0; private lastOn = -1e9; private onUntil = 0; private beatUntil = 0; private strength = 0; private strengthT = 0;
  private slow = 0; private peak = 0.2; private t0 = -1; private lastBeat = -1e9;
  constructor(o: LiveMusicOptions = {}) { this.sensitivity = o.sensitivity ?? 1; this.beat.sensitivity = this.sensitivity; }
  setSensitivity(v: number): void { this.sensitivity = v; this.beat.sensitivity = v; }
  reset(): void { this.beat.reset(); this.prev = null; this.fluxAvg = 0; this.lastOn = -1e9; this.onUntil = 0; this.beatUntil = 0; this.strength = 0; this.slow = 0; this.peak = 0.2; this.t0 = -1; this.lastBeat = -1e9; }
  push(mag: ArrayLike<number>, sampleRate: number, level: number, t: number): MusicFeatures {
    const bands = bandsFromSpectrum(mag, sampleRate, MUSIC_BANDS), bass = bandsFromSpectrum(mag, sampleRate, 1, 20, 150)[0], s = splitBands(bands);
    let flux = 0; if (this.prev && this.prev.length === mag.length) for (let k = 0; k < mag.length; k++) { const d = mag[k] - this.prev[k]; if (d > 0) flux += d; }
    this.prev = Float32Array.from(mag as ArrayLike<number>); flux /= Math.max(1, mag.length) * 0.05;
    const th = 1.6 / Math.max(0.25, this.sensitivity);
    if (flux > Math.max(th * this.fluxAvg, 0.02) && t - this.lastOn >= 0.08) { this.lastOn = t; this.onUntil = t + 0.12; this.strength = clamp01(flux / 2); this.strengthT = t; }
    this.fluxAvg += (flux - this.fluxAvg) * 0.1;
    if (this.beat.push((bands[0] + bands[1] + bands[2]) / 3, t)) { this.beatUntil = t + 0.12; this.lastBeat = t; }
    if (this.t0 < 0) this.t0 = t; const dt = Math.max(0, Math.min(0.2, t - this.t0)); this.t0 = t;
    this.slow += (level - this.slow) * (1 - Math.exp(-dt / 3)); this.peak = Math.max(0.2, this.peak * Math.exp(-dt / 60), this.slow);
    const bpm = this.beat.bpm, per = bpm ? 60 / bpm : 0, phase = per && this.lastBeat > -1e8 ? Math.min(0.999999, ((t - this.lastBeat) % per) / per) : 0;
    return { level: clamp01(level), bass, ...s, bands, onset: t < this.onUntil ? 1 : 0, onsetStrength: clamp01(this.strength * Math.max(0, 1 - (t - this.strengthT) / 0.4)),
      beat: t < this.beatUntil ? 1 : 0, phase, bpm, intensity: clamp01(this.slow / this.peak) };
  }
}
