// Zoom and pan of a chart whose two axes have different units (time and value), like Blender's Graph Editor. Pure range maths plus one DOM-agnostic controller.
// The chart keeps its two ranges (x: [a, b], y: [a, b]) itself; this only changes them. Nothing here knows what the axes mean.
export type Range = [number, number];
export interface ChartRanges { x: Range; y: Range }
/** Zoom a range by `f` (> 1 = closer) keeping the point at fraction `k` (0..1 along the range) fixed. */
export function zoomRange(r: Range, f: number, k: number, minSpan: number): Range { const span = r[1] - r[0], n = Math.max(minSpan, span / f), at = r[0] + span * k; return [at - n * k, at + n * (1 - k)]; }
/** Move a range by a fraction of its own span. */
export function panRange(r: Range, frac: number): Range { const d = (r[1] - r[0]) * frac; return [r[0] + d, r[1] + d]; }

interface ChartEvent { clientX: number; clientY: number; button?: number; ctrlKey?: boolean; shiftKey?: boolean; metaKey?: boolean; deltaX?: number; deltaY?: number; pointerId?: number; key?: string; preventDefault?(): void }
export interface ChartElement {
  addEventListener(t: string, f: (e: any) => void, o?: unknown): void; removeEventListener(t: string, f: (e: any) => void, o?: unknown): void;
  getBoundingClientRect(): { left: number; top: number }; setPointerCapture?(id: number): void; releasePointerCapture?(id: number): void;
}
export interface ChartViewportOptions {
  /** The ranges now shown, and where a change goes. `set(null)` = back to the whole data (the chart's own automatic ranges). */
  get(): ChartRanges; set(r: ChartRanges | null): void;
  /** The plot area inside the element, in px (left, top, width, height). */
  plot(): { l: number; t: number; w: number; h: number };
  /** The whole data's ranges, to keep zooming from collapsing a range to nothing (smallest span = 1/500 of it). */
  full(): ChartRanges;
}
export interface ChartViewportControl { fit(): void; dispose(): void }
/** Wheel = zoom both axes at the pointer, Ctrl+wheel = pan x, Shift+wheel = pan y, middle drag = pan, Ctrl+middle drag = zoom x and y separately, Home (pointer over) = back to the whole data. */
export function attachChartViewport(el: ChartElement, o: ChartViewportOptions): ChartViewportControl {
  let mid: { x: number; y: number; zoom: boolean } | null = null, over = false;
  const minSpans = () => { const f = o.full(); return { x: Math.max(1e-9, (f.x[1] - f.x[0]) / 500), y: Math.max(1e-9, (f.y[1] - f.y[0]) / 500) }; };
  const wheel = (e: ChartEvent) => { e.preventDefault?.(); const p = o.plot(), r = el.getBoundingClientRect(), cur = o.get(), ms = minSpans(), dy = e.deltaY || e.deltaX || 0;
    const kx = Math.min(1, Math.max(0, (e.clientX - r.left - p.l) / p.w)), ky = Math.min(1, Math.max(0, 1 - (e.clientY - r.top - p.t) / p.h));
    if (e.ctrlKey && !e.metaKey) o.set({ x: panRange(cur.x, dy / 500), y: cur.y }); else if (e.shiftKey) o.set({ x: cur.x, y: panRange(cur.y, -dy / 500) });
    else { const f = Math.exp(-dy * 0.0015); o.set({ x: zoomRange(cur.x, f, kx, ms.x), y: zoomRange(cur.y, f, ky, ms.y) }); } };
  const down = (e: ChartEvent) => { if (e.button !== 1) return; e.preventDefault?.(); if (e.pointerId !== undefined) el.setPointerCapture?.(e.pointerId); mid = { x: e.clientX, y: e.clientY, zoom: !!e.ctrlKey }; };
  const move = (e: ChartEvent) => { if (!mid) return; const dx = e.clientX - mid.x, dy = e.clientY - mid.y; mid.x = e.clientX; mid.y = e.clientY; const p = o.plot(), cur = o.get(), ms = minSpans();
    if (mid.zoom) o.set({ x: zoomRange(cur.x, Math.exp(dx * 0.006), 0.5, ms.x), y: zoomRange(cur.y, Math.exp(-dy * 0.006), 0.5, ms.y) }); else o.set({ x: panRange(cur.x, -dx / p.w), y: panRange(cur.y, dy / p.h) }); };
  const up = (e: ChartEvent) => { if (mid && e.pointerId !== undefined) el.releasePointerCapture?.(e.pointerId); mid = null; };
  const key = (e: ChartEvent) => { if (over && e.key === "Home") { e.preventDefault?.(); o.set(null); } };
  const enter = () => { over = true; }, leave = () => { over = false; };
  el.addEventListener("wheel", wheel, { passive: false }); el.addEventListener("pointerdown", down); el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
  el.addEventListener("pointerenter", enter); el.addEventListener("pointerleave", leave); (globalThis as unknown as ChartElement).addEventListener?.("keydown", key);
  return { fit: () => o.set(null), dispose() { el.removeEventListener("wheel", wheel); el.removeEventListener("pointerdown", down); el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); el.removeEventListener("pointerenter", enter); el.removeEventListener("pointerleave", leave); (globalThis as unknown as ChartElement).removeEventListener?.("keydown", key); } };
}
