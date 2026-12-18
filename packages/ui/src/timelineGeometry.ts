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
