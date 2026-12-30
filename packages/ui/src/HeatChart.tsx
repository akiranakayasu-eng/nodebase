import { useEffect, useRef, useState } from "react";
import { tr } from "./i18n";
import { robustRange } from "../../analysis/src";
import { attachChartViewport, type ChartRanges } from "../../ui-model/src/chartview";

const TICK_HZ = 44;
/** Colour ramp (dark → blue → green → yellow → white), t in 0..1 → [r, g, b] 0..255. */
const RAMP: number[][] = [[14, 16, 24], [40, 70, 160], [30, 170, 140], [235, 210, 70], [255, 255, 245]];
function ramp(t: number): [number, number, number] {
  const x = Math.max(0, Math.min(1, t)) * (RAMP.length - 1), i = Math.min(RAMP.length - 2, Math.floor(x)), f = x - i, a = RAMP[i], b = RAMP[i + 1];
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
}

export interface HeatRange { lo: number; hi: number; flat: boolean; C: number; R: number }
/** The colour range is held: it restarts when the signal changes (channel count), the history restarts (fewer rows) or the first range was flat; otherwise it only widens, with a 10 % margin so it is rare. */
export function holdRange(h: HeatRange, rr: [number, number], flat: boolean, lo: number, hi: number, C: number, R: number): void {
  if (h.C !== C || R < h.R || h.flat) { h.lo = lo; h.hi = hi; h.flat = flat; h.C = C; }
  else { const m = 0.1 * (h.hi - h.lo); if (rr[0] < h.lo) h.lo = rr[0] - m; if (rr[1] > h.hi) h.hi = rr[1] + m; }
  h.R = R;
}

/** Heat map for signals with too many channels for lines (hundreds to thousands): x = time (0 = now), y = channel, colour = value. */
export function HeatChart({ rows, span }: { rows: Float32Array[]; span: number }) {
  const cv = useRef<HTMLCanvasElement>(null); const box = useRef<HTMLDivElement>(null);
  // Zoom / pan like Blender (attachChartViewport): the two ranges are fractions of the whole picture (x = time, 0 = oldest; y = channel, 0 = ch 0). null = all.
  const [vw, setVw] = useState<ChartRanges | null>(null); const vwr = useRef<ChartRanges | null>(null); vwr.current = vw;
  useEffect(() => { const el = box.current; if (!el) return; const c = attachChartViewport(el as never, { get: () => vwr.current ?? { x: [0, 1], y: [0, 1] }, set: setVw, plot: () => { const r = el.getBoundingClientRect(); return { l: 0, t: 0, w: r.width, h: r.height }; }, full: () => ({ x: [0, 1], y: [0, 1] }) }); return () => c.dispose(); }, []);
  const [hover, setHover] = useState<{ ch: number; t: number; v: number } | null>(null);
  const full = Math.max(2, span); const shown = rows.slice(-full); const R = shown.length, C = shown[0]?.length ?? 0; // the window is `full` rows long and fixed: rows that have not arrived yet are blank on the left (drawn right-aligned), so the picture never stretches while the buffer fills
  const rowCache = useRef<{ map: WeakMap<Float32Array, Uint8Array>; C: number; Hh: number }>({ map: new WeakMap(), C: -1, Hh: -1 });
  const info = useRef<HeatRange>({ lo: 0, hi: 1, flat: true, C: -1, R: 0 });
  useEffect(() => {
    const c = cv.current; if (!c || !R || !C) return;
    const W = Math.min(full, 360), off = full - R, Hh = Math.min(C, 200); c.width = W; c.height = Hh;
    const sample: number[] = []; const rs = Math.max(1, Math.floor(R / 24)), cs = Math.max(1, Math.floor(C / 64)); for (let r = 0; r < R; r += rs) for (let k = 0; k < C; k += cs) sample.push(shown[r][k]);
    const rr = robustRange(sample, 0, sample.length - 1, 0.01, 0.99, 0) ?? [0, 1]; const flat = !(rr[1] > rr[0] + 1e-12); let lo = flat ? rr[0] - 0.5 : rr[0], hi = flat ? rr[0] + 0.5 : rr[1]; // a flat signal shows as mid-colour
    // The colour range is held: it only widens (with a margin, so it is rare) and is never recomputed from the rows now in the window, which
    // would recolour columns already drawn each time a peak enters or leaves. It restarts when the signal changes (channel count) or the history restarts.
    const hold = info.current; const cache = rowCache.current;
    // Each row is coloured once, when it is first seen, with the range of that moment, and keeps that colour: a later widening of the range only colours rows that arrive afterwards,
    // so what is already drawn never changes. The cache restarts with the signal (channel count, height), a restart of the history or a first, flat range.
    if (cache.C !== C || cache.Hh !== Hh || R < hold.R || hold.flat) { cache.map = new WeakMap(); cache.C = C; cache.Hh = Hh; }
    holdRange(hold, rr as [number, number], flat, lo, hi, C, R); lo = hold.lo; hi = hold.hi;
    const colour = (row: Float32Array): Uint8Array => { let col = cache.map.get(row); if (col) return col; col = new Uint8Array(Hh * 3);
      for (let y = 0; y < Hh; y++) { const k0 = Math.floor((y / Hh) * C), k1 = Math.max(k0 + 1, Math.floor(((y + 1) / Hh) * C)); let sum = 0, n = 0; for (let k = k0; k < k1; k++) { const v = row[k]; if (Number.isFinite(v)) { sum += v; n++; } }
        const [cr, cg, cb] = ramp(n ? (sum / n - lo) / (hi - lo) : 0); col[y * 3] = cr; col[y * 3 + 1] = cg; col[y * 3 + 2] = cb; }
      cache.map.set(row, col); return col; };
    const cols = shown.map(colour);
    const g = c.getContext("2d"); if (!g) return; const img = g.createImageData(W, Hh);
    for (let x = 0; x < W; x++) { const e1 = Math.floor(((x + 1) * full) / W + 1e-9) - off; if (e1 <= 0) continue; const r0 = Math.max(0, Math.floor((x * full) / W + 1e-9) - off), r1 = Math.max(r0 + 1, e1);
      for (let y = 0; y < Hh; y++) { let sr = 0, sg = 0, sb = 0, n = 0; for (let r = r0; r < r1 && r < R; r++) { const col = cols[r]; sr += col[y * 3]; sg += col[y * 3 + 1]; sb += col[y * 3 + 2]; n++; }
        const o = ((Hh - 1 - y) * W + x) * 4; img.data[o] = n ? sr / n : 0; img.data[o + 1] = n ? sg / n : 0; img.data[o + 2] = n ? sb / n : 0; img.data[o + 3] = 255; } }
    g.putImageData(img, 0, 0);
  });
  const move = (e: React.PointerEvent) => { const r = box.current!.getBoundingClientRect(); const gx = (e.clientX - r.left) / r.width, gy = 1 - (e.clientY - r.top) / r.height; if (gx < 0 || gx > 1 || gy < 0 || gy > 1 || !R) return setHover(null); const vr = vwr.current ?? { x: [0, 1], y: [0, 1] }, fx = vr.x[0] + gx * (vr.x[1] - vr.x[0]), fy = vr.y[0] + gy * (vr.y[1] - vr.y[0]); if (fx < 0 || fx > 1 || fy < 0 || fy > 1) return setHover(null); const ri = Math.min(R - 1, Math.floor(fx * R)), ch = Math.min(C - 1, Math.floor(fy * C)); setHover({ ch, t: (ri - (R - 1)) / TICK_HZ, v: shown[ri][ch] }); };
  const lab: React.CSSProperties = { position: "absolute", fontSize: "var(--nb-font-1)", color: "var(--nb-muted)", pointerEvents: "none", fontVariantNumeric: "tabular-nums" };
  return <div style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0, minHeight: 0 }}>
    <div ref={box} data-testid="heat" onPointerMove={move} onPointerLeave={() => setHover(null)} style={{ position: "relative", flex: 1, minHeight: 64, background: "var(--nb-bg)", borderRadius: "var(--nb-radius)", overflow: "hidden" }}>
      <canvas ref={cv} data-testid="heat-canvas" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block", transformOrigin: "0 0", imageRendering: vw ? "pixelated" : "auto", transform: vw ? `translate(${(-vw.x[0] / (vw.x[1] - vw.x[0])) * 100}%, ${(-(1 - vw.y[1]) / (vw.y[1] - vw.y[0])) * 100}%) scale(${1 / (vw.x[1] - vw.x[0])}, ${1 / (vw.y[1] - vw.y[0])})` : undefined }} />
      <span style={{ ...lab, left: "var(--nb-space-1)", top: "var(--nb-space-1)" }}>ch {Math.round(((vw?.y[1] ?? 1)) * (C - 1))}</span>
      <span style={{ ...lab, left: "var(--nb-space-1)", bottom: "var(--nb-space-1)" }}>ch {Math.round((vw?.y[0] ?? 0) * (C - 1))} · {(-(full - 1) * (1 - (vw?.x[0] ?? 0)) / TICK_HZ).toFixed(1)} s</span>
      <span style={{ ...lab, right: "var(--nb-space-1)", bottom: "var(--nb-space-1)" }}>{(-(full - 1) * (1 - (vw?.x[1] ?? 1)) / TICK_HZ).toFixed(1)} s</span>
      {hover && <span data-testid="heat-readout" style={{ ...lab, left: "50%", top: "var(--nb-space-1)", color: "var(--nb-fg)", background: "var(--nb-panel)", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: "var(--nb-radius-sm)", padding: "0 var(--nb-space-2)" }}>ch {hover.ch} · {hover.t.toFixed(2)} s · {Number(hover.v.toPrecision(4))}</span>}
    </div>
    <div style={{ flex: "0 0 auto", color: "var(--nb-muted)", fontSize: "var(--nb-font-1)", marginTop: "var(--nb-space-1)" }} data-testid="heat-help">{tr(`ヒートマップ（${C} ch）：横 = 時間、縦 = チャンネル、色 = 値（暗 ${Number(info.current.lo.toPrecision(3))} → 明 ${Number(info.current.hi.toPrecision(3))}）。ポインタで値を読む`, `Heat map (${C} ch): x = time, y = channel, colour = value (dark ${Number(info.current.lo.toPrecision(3))} → light ${Number(info.current.hi.toPrecision(3))}). Point to read a value`)}</div>
  </div>;
}
