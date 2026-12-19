// @nodebase/analysis — pure functions over sampled signals. No UI, no DOM, no app names.
// Everything takes plain number arrays (NaN = missing) and sample rates in Hz.

export interface Stats { min: number; max: number; mean: number; rms: number }

/** min / max / mean / RMS over vals[a..b] (inclusive, either order). NaN samples are skipped. */
export function statsOf(vals: ArrayLike<number>, a: number, b: number): Stats | null {
  const lo = Math.max(0, Math.min(a, b)), hi = Math.min(vals.length - 1, Math.max(a, b));
  let mn = Infinity, mx = -Infinity, s = 0, s2 = 0, n = 0;
  for (let i = lo; i <= hi; i++) { const v = vals[i]; if (!Number.isFinite(v)) continue; if (v < mn) mn = v; if (v > mx) mx = v; s += v; s2 += v * v; n++; }
  return n ? { min: mn, max: mx, mean: s / n, rms: Math.sqrt(s2 / n) } : null;
}

export interface Period { /** period in samples (fractional) */ samples: number; /** period in seconds */ seconds: number; /** frequency in Hz */ hz: number; /** 0..1, normalised autocorrelation at that lag (how periodic) */ strength: number }

/**
 * Detect the dominant period by autocorrelation. Uses the most recent `maxSamples` samples.
 * Returns null when the signal is flat, too short (< 2 periods of data), or not periodic enough (strength < minStrength).
 */
export function detectPeriod(vals: ArrayLike<number>, rateHz: number, opts: { maxSamples?: number; minLag?: number; minStrength?: number } = {}): Period | null {
  const maxSamples = opts.maxSamples ?? 1320, minLag = opts.minLag ?? 4, minStrength = opts.minStrength ?? 0.3;
  const start = Math.max(0, vals.length - maxSamples);
  const x: number[] = []; for (let i = start; i < vals.length; i++) { const v = vals[i]; if (!Number.isFinite(v)) return null; x.push(v); }
  const N = x.length; if (N < minLag * 4) return null;
  let m = 0; for (const v of x) m += v; m /= N;
  let r0 = 0; for (let i = 0; i < N; i++) { x[i] -= m; r0 += x[i] * x[i]; }
  if (r0 < 1e-12 * N) return null;
  const maxLag = Math.floor(N / 2);
  const r = new Float64Array(maxLag + 2);
  for (let lag = 1; lag <= maxLag + 1 && lag < N; lag++) { let s = 0; for (let i = 0; i + lag < N; i++) s += x[i] * x[i + lag]; r[lag] = s / r0 * (N / (N - lag)); } // unbiased
  // skip the first lobe (until r drops below 0), then take the highest peak; prefer the first strong one so harmonics don't win
  let lag = minLag; while (lag <= maxLag && r[lag] > 0) lag++;
  let best = -1, bestV = -Infinity;
  for (let l = Math.max(lag, minLag + 1); l <= maxLag; l++) if (r[l] >= r[l - 1] && r[l] >= r[l + 1] && r[l] > bestV) { best = l; bestV = r[l]; if (bestV > 0.9) break; }
  if (best < 0 || bestV < minStrength) return null;
  // keep the earliest peak that is nearly as strong (fundamental, not a multiple)
  for (let l = Math.max(lag, minLag + 1); l < best; l++) if (r[l] >= r[l - 1] && r[l] >= r[l + 1] && r[l] >= bestV * 0.9) { best = l; bestV = r[l]; break; }
  const a = r[best - 1], b = r[best], c = r[best + 1], den = a - 2 * b + c; // parabolic refinement
  const off = den !== 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / den)) : 0;
  const samples = best + off;
  return { samples, seconds: samples / rateHz, hz: rateHz / samples, strength: Math.min(1, bestV) };
}

/** A window width (seconds) that shows `cycles` periods, snapped to the next 1-2-5 step and clamped to [minSec, maxSec]. */
export function autoWindow(periodSec: number, cycles = 4, minSec = 2, maxSec = 60): number {
  const raw = Math.max(minSec, Math.min(maxSec, periodSec * cycles));
  const p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p;
  const step = f <= 1.05 ? 1 : f <= 2.1 ? 2 : f <= 5.25 ? 5 : 10; // a little slack so 4 x 0.5 s lands on 2 s
  return Math.max(minSec, Math.min(maxSec, step * p));
}

/** "Nice" tick values (1-2-5 steps) covering [lo, hi] with about `count` ticks. */
export function niceTicks(lo: number, hi: number, count: number): number[] {
  const span = hi - lo; if (!(span > 0) || !Number.isFinite(span)) return [lo];
  const raw = span / Math.max(1, count), p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p;
  const step = (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p;
  const out: number[] = []; for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step) out.push(Number(v.toFixed(10)));
  return out;
}

/** Index of the first rising crossing of `level` at or after `from` (trigger position, like an oscilloscope), or -1. */
export function risingTrigger(vals: ArrayLike<number>, level: number, from = 1): number {
  for (let i = Math.max(1, from); i < vals.length; i++) if (vals[i - 1] < level && vals[i] >= level) return i;
  return -1;
}

/** Index of the last rising crossing of `level` (or -1). */
export function lastRising(vals: ArrayLike<number>, level: number): number {
  for (let i = vals.length - 1; i >= 1; i--) if (vals[i - 1] < level && vals[i] >= level) return i;
  return -1;
}

export interface Folded { /** one resampled cycle each, newest first; every cycle has `points` values */ cycles: number[][]; /** point-wise mean over all cycles */ mean: number[]; points: number }

/** Sub-sample positions of every rising crossing of `level`, oldest first. */
export function risingCrossings(vals: ArrayLike<number>, level: number): number[] {
  const out: number[] = [];
  for (let i = 1; i < vals.length; i++) { const a = vals[i - 1], b = vals[i]; if (a < level && b >= level) out.push(i - 1 + (level - a) / (b - a || 1)); }
  return out;
}

/**
 * Cut `vals` into whole cycles, each from one rising crossing of the signal mean to the next (an oscilloscope-style
 * trigger, so a periodic motion stands still and a slightly wrong period estimate cannot make the cycles drift),
 * resample each to `points`, and average. Crossings closer than 0.5 x `periodSamples` are treated as noise.
 * Falls back to fixed-length cycles when there are too few crossings. Returns null with fewer than `minCycles` cycles.
 */
export function foldByPeriod(vals: ArrayLike<number>, periodSamples: number, opts: { points?: number; maxCycles?: number; minCycles?: number } = {}): Folded | null {
  const points = opts.points ?? Math.max(8, Math.min(400, Math.round(periodSamples))), maxCycles = opts.maxCycles ?? 12, minCycles = opts.minCycles ?? 2;
  let sum = 0, cnt = 0; for (let i = 0; i < vals.length; i++) if (Number.isFinite(vals[i])) { sum += vals[i]; cnt++; }
  if (!cnt || !(periodSamples >= 2)) return null;
  const level = sum / cnt;
  const at = (x: number) => { const i0 = Math.floor(x), f = x - i0, v0 = vals[i0], v1 = vals[Math.min(vals.length - 1, i0 + 1)]; return Number.isFinite(v0) && Number.isFinite(v1) ? v0 + (v1 - v0) * f : NaN; };
  const cut = (s: number, len: number) => Array.from({ length: points }, (_, j) => at(s + (j / points) * len));
  const cs = risingCrossings(vals, level); const ok: number[] = []; for (const c of cs) { if (!ok.length || c - ok[ok.length - 1] >= periodSamples * 0.5) ok.push(c); }
  const cycles: number[][] = [];
  if (ok.length >= minCycles + 1) for (let k = ok.length - 1; k >= 1 && cycles.length < maxCycles; k--) { const len = ok[k] - ok[k - 1]; if (len < periodSamples * 0.5 || len > periodSamples * 1.8) continue; cycles.push(cut(ok[k - 1], len)); }
  if (cycles.length < minCycles) { cycles.length = 0; const a = lastRising(vals, level); if (a < 0) return null; for (let k = 1; k <= maxCycles; k++) { const st = a - k * periodSamples; if (st < 0) break; cycles.push(cut(st, periodSamples)); } }
  if (cycles.length < minCycles) return null;
  const mean = Array.from({ length: points }, (_, j) => { let s2 = 0, n = 0; for (const c of cycles) if (Number.isFinite(c[j])) { s2 += c[j]; n++; } return n ? s2 / n : NaN; });
  return { cycles, mean, points };
}

/** Start index for a triggered window: the latest rising crossing of the mean at which a whole window of `win` samples still fits, or -1. */
export function triggerStart(vals: ArrayLike<number>, win: number): number {
  let sum = 0, cnt = 0; for (let i = 0; i < vals.length; i++) if (Number.isFinite(vals[i])) { sum += vals[i]; cnt++; }
  if (!cnt) return -1; const cs = risingCrossings(vals, sum / cnt);
  for (let k = cs.length - 1; k >= 0; k--) { const a = Math.ceil(cs[k]); if (a + win <= vals.length) return a; }
  return -1;
}

/** Robust value range: the [lo, hi] percentiles (default 1 % / 99 %), padded by `pad` of the span, so one outlier does not squash the trace. */
export function robustRange(vals: ArrayLike<number>, i0 = 0, i1 = vals.length - 1, lo = 0.01, hi = 0.99, pad = 0.1): [number, number] | null {
  const xs: number[] = []; for (let i = Math.max(0, i0); i <= Math.min(vals.length - 1, i1); i++) if (Number.isFinite(vals[i])) xs.push(vals[i]);
  if (!xs.length) return null; xs.sort((p, q) => p - q);
  const at = (q: number) => xs[Math.min(xs.length - 1, Math.max(0, Math.round(q * (xs.length - 1))))];
  const a = at(lo), b = at(hi), d = (b - a) * pad; return [a - d, b + d];
}

/** In-place radix-2 FFT (length must be a power of two). */
export function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length; if (n & (n - 1)) throw new Error("fft: length must be a power of two");
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) { const ang = (-2 * Math.PI) / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let k = 0; k < len / 2; k++) { const a = i + k, b = a + len / 2, tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr; re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti; const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr; } } }
}

export interface Spectrum { /** Hz, 0 … rate/2 */ freqs: number[]; /** amplitude (a sine of amplitude 1 shows 1) */ mag: number[]; /** samples used */ n: number }

/** Amplitude spectrum of the most recent `maxSamples` (rounded down to a power of two) samples: mean removed, Hann window. Null with fewer than 8 finite samples. */
export function powerSpectrum(vals: ArrayLike<number>, rateHz: number, maxSamples = 2048): Spectrum | null {
  let n = 8; while (n * 2 <= Math.min(maxSamples, vals.length)) n *= 2; if (vals.length < 8) return null;
  const re = new Float64Array(n), im = new Float64Array(n); let m = 0; for (let i = 0; i < n; i++) { const v = vals[vals.length - n + i]; if (!Number.isFinite(v)) return null; re[i] = v; m += v; } m /= n;
  let g = 0; for (let i = 0; i < n; i++) { const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n); re[i] = (re[i] - m) * w; g += w; }
  fft(re, im);
  const freqs: number[] = [], mag: number[] = []; for (let k = 0; k <= n / 2; k++) { freqs.push((k * rateHz) / n); mag.push(((k === 0 || k === n / 2 ? 1 : 2) * Math.hypot(re[k], im[k])) / g); }
  return { freqs, mag, n };
}

/** Centred moving average over `win` samples (odd; the window shrinks at the ends). NaN samples are skipped. */
export function smooth(vals: ArrayLike<number>, win: number): number[] {
  const h = Math.max(0, Math.floor(win / 2)); const out: number[] = [];
  for (let i = 0; i < vals.length; i++) { let s = 0, n = 0; for (let k = Math.max(0, i - h); k <= Math.min(vals.length - 1, i + h); k++) if (Number.isFinite(vals[k])) { s += vals[k]; n++; } out.push(Number.isFinite(vals[i]) && n ? s / n : NaN); }
  return out;
}

/** Derivative per second by central differences (one-sided at the ends). */
export function derivative(vals: ArrayLike<number>, rateHz: number): number[] {
  const n = vals.length, out: number[] = [];
  for (let i = 0; i < n; i++) { const a = vals[Math.max(0, i - 1)], b = vals[Math.min(n - 1, i + 1)], d = Math.min(n - 1, i + 1) - Math.max(0, i - 1); out.push(Number.isFinite(a) && Number.isFinite(b) && d ? ((b - a) / d) * rateHz : NaN); }
  return out;
}

/** Local maxima: indices of peaks that stand at least `minProminence` above the lower of the two valleys on either side, at least `minDistance` apart (higher peak wins). Highest first. */
export function peaks(vals: ArrayLike<number>, opts: { minProminence?: number; minDistance?: number } = {}): number[] {
  const prom = opts.minProminence ?? 0, dist = opts.minDistance ?? 1, cand: number[] = [];
  for (let i = 1; i < vals.length - 1; i++) if (vals[i] > vals[i - 1] && vals[i] >= vals[i + 1]) {
    let l = i, lmin = vals[i]; for (let k = i - 1; k >= 0 && vals[k] <= vals[i]; k--) { lmin = Math.min(lmin, vals[k]); l = k; }
    let rmin = vals[i]; for (let k = i + 1; k < vals.length && vals[k] <= vals[i]; k++) rmin = Math.min(rmin, vals[k]);
    if (vals[i] - Math.max(lmin, rmin) >= prom) cand.push(i); void l; }
  cand.sort((a, b) => vals[b] - vals[a]); const out: number[] = []; for (const c of cand) if (out.every((o) => Math.abs(o - c) >= dist)) out.push(c);
  return out;
}
export * from "./sense";
export * from "./body";
export * from "./features";
export * from "./hand";
export * from "./handJoints";
