// Following a live, noisy row of numbers (tracked angles, positions, faders …) and settling on a stored row when the live one comes near it.
// Pure and app-neutral: numbers in, numbers out; the caller gives the time in seconds.

const median = (v: number[]): number => { const s = v.slice().sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const NOISE_SHORT = 0.07;   // seconds: the least time looked at while moving fast (two or three pictures of a 30 a second camera); design value
const shortOf = (window: number): number => Math.min(window, Math.max(window / 3, NOISE_SHORT));
/** About how late a fast movement comes out of `createNoiseWindow` (seconds): half the short time. A slow drift comes up to half the whole window late. */
export const noiseWindowDelay = (window: number): number => (window > 0 ? shortOf(window) / 2 : 0);
/**
 * Noise reduction over the last `window` seconds, for a row of live numbers read now and then (a camera's pictures) and drawn more often.
 * Each value is the average of its last `window` seconds without the outliers (Tukey's biweight round the median, 3 robust deviations), so one bad
 * reading does nothing. While the last third of the window has clearly left the rest (a real movement, not noise), that third is used, to lag less.
 * window 0 = the last reading, untouched. The window may change at any time.
 */
export function createNoiseWindow(): { push(t: number, x: ArrayLike<number>): void; at(t: number, window: number): number[]; reset(): void } {
  const KEEP = 2; let h: { t: number; x: number[] }[] = [];
  // each reading counts for as long as it was the newest one inside the window
  const even = (k: number, t: number, w: number): number => { const v: number[] = [], len: number[] = [];
    for (let i = h.length - 1; i >= 0; i--) { const to = i === h.length - 1 ? t : h[i + 1].t; if (to <= t - w && v.length) break; v.push(h[i].x[k]); len.push(Math.max(1e-6, to - Math.max(h[i].t, t - w))); }
    const m = median(v), dev = Math.max(1e-9, 1.4826 * median(v.map((q) => Math.abs(q - m)))); let s = 0, n = 0;
    for (let i = 0; i < v.length; i++) { const u = v.length < 3 ? 0 : (v[i] - m) / (3 * dev), g = Math.abs(u) < 1 ? (1 - u * u) ** 2 * len[i] : 0; s += v[i] * g; n += g; } return n > 0 ? s / n : m; };
  return {
    push(t, x) { if (h.length && (h[0].x.length !== x.length || t < h[h.length - 1].t)) h = []; if (h.length && h[h.length - 1].t === t) h.pop(); h.push({ t, x: Array.from(x) }); while (h.length > 2 && h[1].t < t - KEEP) h.shift(); },
    at(t, window) {
      if (!h.length) return []; const last = h[h.length - 1].x, w = Math.min(KEEP, window); if (!(w > 0)) return [...last]; const s = shortOf(w), from = h.findIndex((q) => q.t > t - w), a = from < 0 ? h.length : Math.max(1, from);
      return last.map((_, k) => { const all = even(k, t, w); if (s >= w) return all; const step: number[] = []; for (let i = a; i < h.length; i++) step.push(Math.abs(h[i].x[k] - h[i - 1].x[k]));
        // how far the newest part has moved, against the usual change from one reading to the next
        const now = even(k, t, s), gap = Math.abs(now - all); if (gap === 0) return all; const usual = step.length ? median(step) : 0, u = Math.min(1, Math.max(0, (usual > 0 ? gap / usual : Infinity) - 1) / 1.5); return all + (now - all) * u * u * u * (10 - 15 * u + 6 * u * u); });
    },
    reset() { h = []; },
  };
}

export interface OneEuroOptions { /** Hz; lower = steadier while still */ minCutoff: number; /** how fast the cutoff rises with speed; higher = less lag while moving */ beta: number; /** Hz, cutoff of the speed estimate (default 1) */ dCutoff?: number }
/** The 1€ filter (Casiez, Roussel, Vogel, CHI 2012, doi 10.1145/2207676.2208639) for a row of numbers: strong smoothing while slow, little lag while fast. */
export function createOneEuro(): { step(t: number, x: ArrayLike<number>, o: OneEuroOptions): number[]; reset(): void } {
  let last: { t: number; x: number[]; dx: number[] } | null = null;
  const alpha = (cut: number, dt: number) => { const r = 2 * Math.PI * cut * dt; return r / (r + 1); };
  return {
    step(t, x, o) {
      if (!last || last.x.length !== x.length || t < last.t) { last = { t, x: Array.from(x), dx: Array.from(x, () => 0) }; return [...last.x]; }
      const dt = t - last.t; if (dt <= 0) return [...last.x];
      const ad = alpha(o.dCutoff ?? 1, dt), out: number[] = [], d: number[] = [];
      for (let i = 0; i < x.length; i++) { const s = last.dx[i] + ad * ((x[i] - last.x[i]) / dt - last.dx[i]), a = alpha(o.minCutoff + o.beta * Math.abs(s), dt); d.push(s); out.push(last.x[i] + a * (x[i] - last.x[i])); }
      last = { t, x: out, dx: d }; return [...out];
    },
    reset() { last = null; },
  };
}

/** Distance between two rows in their own unit: the mean square difference inside each group, averaged over the groups, square root (a group with many members does not
 *  outweigh one with few). Members with `use` false are left out; a group with none left is not counted. Infinity when nothing is left. */
export function groupedDistance(a: ArrayLike<number>, b: ArrayLike<number>, groups: ArrayLike<number | string>, use?: ArrayLike<boolean>): number {
  const sum = new Map<number | string, [number, number]>();
  for (let i = 0; i < a.length; i++) { if (use && !use[i]) continue; const d = a[i] - b[i]; if (!Number.isFinite(d)) continue; const s = sum.get(groups[i]) ?? [0, 0]; s[0] += d * d; s[1]++; sum.set(groups[i], s); }
  if (!sum.size) return Infinity; let m = 0; for (const [s, n] of sum.values()) m += s / n; return Math.sqrt(m / sum.size);
}

export interface SnapOptions { /** take a candidate nearer than this */ enter: number; /** let it go when farther than this (above `enter`, so it does not flicker at the edge) */ leave: number; /** the nearest must beat the second by this much */ margin: number; /** seconds it must stay so */ hold: number; /** seconds of the move from one to the other */ blend: number }
export interface SnapCandidate { id: string; values: ArrayLike<number> }
export interface SnapState { /** what to show now */ values: number[]; /** the candidate held, or null while following */ id: string | null; /** every candidate with its distance, nearest first */ ranked: { id: string; d: number }[]; /** a move is running */ moving: boolean }
/** The minimum-jerk curve 0 → 1 (Flash & Hogan 1985). */
export const minJerk = (u: number): number => { const x = Math.min(1, Math.max(0, u)); return x * x * x * (10 - 15 * x + 6 * x * x); };
/**
 * Follow a live row, or hold the stored row it is near. What is shown never jumps: at every switch the difference between what was shown and the new target is kept
 * and faded out along the minimum-jerk curve in `blend` seconds, on top of a target that may still be moving.
 */
export function createSnapFollower(): { /** `on` false = always follow. `rejoin` = the live row was lost and is back: fade to it instead of jumping. */ step(t: number, live: ArrayLike<number>, candidates: SnapCandidate[], distance: (a: ArrayLike<number>, b: ArrayLike<number>) => number, o: SnapOptions, on: boolean, rejoin?: boolean): SnapState; reset(): void } {
  let held: string | null = null, want: { id: string; since: number } | null = null, shown: number[] | null = null, rest: { from: number[]; t0: number } | null = null;
  return {
    step(t, live, candidates, distance, o, on, rejoin = false) {
      const ranked = candidates.map((c) => ({ id: c.id, d: distance(live, c.values) })).sort((a, b) => a.d - b.d), first = ranked[0], second = ranked[1];
      const before = held, leave = Math.max(o.leave, o.enter);
      if (!on) { held = null; want = null; } else {
        const ok = first && first.d <= o.enter && (!second || second.d - first.d >= o.margin) ? first.id : null;
        if (!ok || ok === held) want = null; else if (want?.id !== ok) want = { id: ok, since: t };
        const mine = held === null ? undefined : ranked.find((r) => r.id === held);
        if (held !== null && (!mine || mine.d > leave)) held = null;
        if (want && t - want.since >= o.hold) { held = want.id; want = null; }
      }
      const target = Array.from(held === null ? live : candidates.find((c) => c.id === held)!.values);
      if (shown && shown.length === target.length && (held !== before || rejoin)) { const s = shown; rest = { from: target.map((v, i) => s[i] - v), t0: t }; }
      const u = rest ? (o.blend > 0 ? (t - rest.t0) / o.blend : 1) : 1, k = 1 - minJerk(u), r = rest;
      const values = r && k > 0 ? target.map((v, i) => v + (r.from[i] ?? 0) * k) : target; if (u >= 1) rest = null;
      shown = values; return { values: [...values], id: held, ranked, moving: rest !== null };
    },
    reset() { held = null; want = null; shown = null; rest = null; },
  };
}
/** Offset and gain that take two measured values to two wanted ones: wanted = measured × gain + offset. With the two measurements closer than `minSpan`, or a gain outside
 *  `gains`, only the offset is taken (from the first pair), since the gain would be noise. */
export function twoPointFit(m1: number, w1: number, m2: number, w2: number, minSpan: number, gains: [number, number] = [0.5, 2]): { offset: number; gain: number } {
  const span = m2 - m1, g = Math.abs(span) >= minSpan ? (w2 - w1) / span : NaN, gain = g >= gains[0] && g <= gains[1] ? g : 1; return { gain, offset: w1 - m1 * gain };
}
