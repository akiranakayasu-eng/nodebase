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

/**
 * Cut `vals` into whole cycles of `periodSamples`, aligned to the last rising crossing of the signal mean
 * (an oscilloscope-style trigger, so a periodic motion stands still), resample each to `points`, and average.
 * Returns null when fewer than `minCycles` whole cycles fit before the trigger.
 */
export function foldByPeriod(vals: ArrayLike<number>, periodSamples: number, opts: { points?: number; maxCycles?: number; minCycles?: number } = {}): Folded | null {
  const points = opts.points ?? Math.max(8, Math.min(400, Math.round(periodSamples))), maxCycles = opts.maxCycles ?? 12, minCycles = opts.minCycles ?? 2;
  let sum = 0, cnt = 0; for (let i = 0; i < vals.length; i++) if (Number.isFinite(vals[i])) { sum += vals[i]; cnt++; }
  if (!cnt || !(periodSamples >= 2)) return null;
  const a = lastRising(vals, sum / cnt); if (a < 0) return null;
  const cycles: number[][] = [];
  for (let k = 1; k <= maxCycles; k++) {
    const s = a - k * periodSamples; if (s < 0) break;
    const row: number[] = []; for (let j = 0; j < points; j++) { const x = s + (j / points) * periodSamples, i0 = Math.floor(x), f = x - i0, v0 = vals[i0], v1 = vals[Math.min(vals.length - 1, i0 + 1)]; row.push(Number.isFinite(v0) && Number.isFinite(v1) ? v0 + (v1 - v0) * f : NaN); }
    cycles.push(row);
  }
  if (cycles.length < minCycles) return null;
  const mean = Array.from({ length: points }, (_, j) => { let s = 0, n = 0; for (const c of cycles) if (Number.isFinite(c[j])) { s += c[j]; n++; } return n ? s / n : NaN; });
  return { cycles, mean, points };
}

/** Robust value range: the [lo, hi] percentiles (default 1 % / 99 %), padded by `pad` of the span, so one outlier does not squash the trace. */
export function robustRange(vals: ArrayLike<number>, i0 = 0, i1 = vals.length - 1, lo = 0.01, hi = 0.99, pad = 0.1): [number, number] | null {
  const xs: number[] = []; for (let i = Math.max(0, i0); i <= Math.min(vals.length - 1, i1); i++) if (Number.isFinite(vals[i])) xs.push(vals[i]);
  if (!xs.length) return null; xs.sort((p, q) => p - q);
  const at = (q: number) => xs[Math.min(xs.length - 1, Math.max(0, Math.round(q * (xs.length - 1))))];
  const a = at(lo), b = at(hi), d = (b - a) * pad; return [a - d, b + d];
}
