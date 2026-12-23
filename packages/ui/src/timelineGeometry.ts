// Pure geometry for the timeline panel (no React): time <-> pixel, zoom, ruler ticks. Tested in tests/timelineGeometry.test.ts.
export interface TimeView { pxPerSec: number; scroll: number } // scroll = seconds at the left edge
export const MIN_PPS = 2, MAX_PPS = 2000;
export const clampPps = (p: number) => Math.min(MAX_PPS, Math.max(MIN_PPS, p));
export const timeToX = (v: TimeView, t: number) => (t - v.scroll) * v.pxPerSec;
export const xToTime = (v: TimeView, x: number) => x / v.pxPerSec + v.scroll;
/** Zoom keeping the time under `anchorX` fixed (wheel zoom). */
export function zoomAt(v: TimeView, factor: number, anchorX: number): TimeView {
  const t = xToTime(v, anchorX), pps = clampPps(v.pxPerSec * factor);
  return { pxPerSec: pps, scroll: Math.max(0, t - anchorX / pps) };
}
/** Fit [0, duration] into `width` px (a little room on the right). */
/** The overview strip: the visible window after one of its ends is dragged to time `t` (the other end stays). `width` is the track area in px.
 *  The window keeps a minimum span (the zoom limit) and stays inside 0…duration. */
export function overviewResize(v: TimeView, width: number, duration: number, edge: "start" | "end", t: number): TimeView {
  const dur = Math.max(duration, 0.001), a = v.scroll, b = v.scroll + width / v.pxPerSec, x = Math.max(0, Math.min(dur, t));
  const lo = edge === "start" ? Math.min(x, b) : a, hi = edge === "start" ? b : Math.max(x, a), pps = clampPps(width / Math.max(hi - lo, 1e-6)), span = width / pps;
  return { pxPerSec: pps, scroll: Math.max(0, edge === "start" ? hi - span : lo) };
}
export function fit(duration: number, width: number): TimeView { return { pxPerSec: clampPps((width - 16) / Math.max(duration, 0.001)), scroll: 0 }; }
/** Ruler ticks: a major tick every nice step (1·2·5 × 10^n seconds) at least `minPx` apart. */
export function rulerTicks(v: TimeView, width: number, minPx = 64): { t: number; major: boolean }[] {
  const raw = minPx / v.pxPerSec, p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p;
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p, t0 = v.scroll, t1 = xToTime(v, width), out: { t: number; major: boolean }[] = [];
  for (let t = Math.ceil(t0 / step) * step; t <= t1 + 1e-9; t += step) out.push({ t: Number(t.toFixed(9)), major: true });
  return out;
}
/** Timecode text m:ss.f for the readout (fixed width digits). */
export function clock(t: number, decimals = 1): string {
  const s = Math.max(0, t), m = Math.floor(s / 60), r = s - m * 60, w = decimals ? decimals + 3 : 2;
  return `${m}:${r.toFixed(decimals).padStart(w, "0")}`;
}

/** Ruler grid: major ticks (labelled) and minor ticks (4 between two majors), so the ruler reads like a real scale. */
export function rulerGrid(v: TimeView, width: number, minPx = 64): { t: number; major: boolean }[] {
  const majors = rulerTicks(v, width, minPx); if (majors.length < 1) return [];
  const raw = minPx / v.pxPerSec, p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p, step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p, sub = step / 5;
  const t0 = v.scroll, t1 = xToTime(v, width), out: { t: number; major: boolean }[] = [];
  for (let i = Math.ceil(t0 / sub - 1e-9); i * sub <= t1 + 1e-9; i++) { const t = Number((i * sub).toFixed(9)); out.push({ t, major: i % 5 === 0 }); }
  return out;
}
/** Timecode MM:SS:FF (frames from the composition's fps) for the big readout. Fixed width digits. */
export function timecode(t: number, fps: number): string {
  const f = Math.max(1, Math.round(fps)), total = Math.max(0, Math.round(t * f)), ff = total % f, s = Math.floor(total / f), ss = s % 60, mm = Math.floor(s / 60);
  const d = (n: number, w = 2) => String(n).padStart(w, "0"); return `${d(mm)}:${d(ss)}:${d(ff)}`;
}
/** Zoom slider position (0–1, logarithmic) <-> pixels per second. */
export const ppsToSlider = (pps: number) => (Math.log(clampPps(pps)) - Math.log(MIN_PPS)) / (Math.log(MAX_PPS) - Math.log(MIN_PPS));
export const sliderToPps = (x: number) => clampPps(Math.exp(Math.log(MIN_PPS) + Math.min(1, Math.max(0, x)) * (Math.log(MAX_PPS) - Math.log(MIN_PPS))));

/**
 * Read a time the way people write it: seconds ("18.35", "18.35s"), minutes ("0:18.35"), timecode min:sec:frame ("0:18:10"), or frames ("550f").
 * Returns seconds, or null when it is not a time. `fps` is needed for frames and timecode.
 */
export function parseTime(text: string, fps: number): number | null {
  const x = text.trim().toLowerCase(); if (!x) return null; const f = Math.max(1, fps);
  let m = /^(\d+(?:\.\d+)?)\s*f$/.exec(x); if (m) return Number(m[1]) / f;
  m = /^(\d+(?:\.\d+)?)\s*s?$/.exec(x); if (m) return Number(m[1]);
  m = /^(\d+):(\d+(?:\.\d+)?)$/.exec(x); if (m) return Number(m[1]) * 60 + Number(m[2]);
  m = /^(\d+):(\d+):(\d+)$/.exec(x); if (m) return Number(m[1]) * 60 + Number(m[2]) + Number(m[3]) / f;
  return null;
}
