// Pen strokes drawn over a view (domSketch.tsx): the data and the rules, pure so they are tested without a DOM.
// Points are fractions of the view's box (0…1), so strokes stay in place when the view is resized.
export interface SketchStroke { color: string; /** Line width in CSS pixels of the view. */ width: number; points: [number, number][] }

/** A point of the view box as a fraction, kept inside the box. */
export function sketchPoint(x: number, y: number, w: number, h: number): [number, number] {
  const c = (v: number) => Math.min(1, Math.max(0, v)); return [c(w > 0 ? x / w : 0), c(h > 0 ? y / h : 0)];
}
/** Add a point to a stroke, unless it is closer than `min` (a fraction) to the last one (keeps strokes light). */
export function sketchExtend(s: SketchStroke, p: [number, number], min = 0.002): SketchStroke {
  const l = s.points[s.points.length - 1]; if (l && Math.hypot(p[0] - l[0], p[1] - l[1]) < min) return s;
  return { ...s, points: [...s.points, p] };
}
/** The eraser: every stroke with a point within `r` (a fraction of the box width; y is scaled by `aspect` = height / width) of `p` is removed whole. */
export function sketchErase(strokes: SketchStroke[], p: [number, number], r: number, aspect = 1): SketchStroke[] {
  const hit = (s: SketchStroke) => s.points.some((q) => Math.hypot(q[0] - p[0], (q[1] - p[1]) * aspect) <= r);
  const out = strokes.filter((s) => !hit(s)); return out.length === strokes.length ? strokes : out;
}
/** Draw the strokes into a 2D context of `w` × `h` pixels; `scale` = those pixels per CSS pixel of the view (for the line width). */
export function sketchDraw(g: Pick<CanvasRenderingContext2D, "beginPath" | "moveTo" | "lineTo" | "stroke" | "arc" | "fill"> & { strokeStyle: unknown; fillStyle: unknown; lineWidth: number; lineCap: unknown; lineJoin: unknown }, strokes: SketchStroke[], w: number, h: number, scale = 1): void {
  g.lineCap = "round"; g.lineJoin = "round";
  for (const s of strokes) {
    if (!s.points.length) continue; g.strokeStyle = s.color; g.fillStyle = s.color; g.lineWidth = s.width * scale;
    if (s.points.length === 1) { g.beginPath(); g.arc(s.points[0][0] * w, s.points[0][1] * h, (s.width * scale) / 2, 0, Math.PI * 2); g.fill(); continue; }
    g.beginPath(); g.moveTo(s.points[0][0] * w, s.points[0][1] * h); for (const q of s.points.slice(1)) g.lineTo(q[0] * w, q[1] * h); g.stroke();
  }
}
