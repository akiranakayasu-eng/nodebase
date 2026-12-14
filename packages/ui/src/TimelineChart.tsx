import { useEffect, useRef, useState } from "react";
import { tr } from "./i18n";

export const TICK_HZ = 44;
/** One drawn line: its values per sample (oldest first, NaN = no sample), colour and label. `norm` = drawn normalised to its own range (a parameter among channels). */
export interface ChartSeries { key: string; label: string; color: string; vals: number[]; unit?: string; norm?: boolean; dash?: string }
export type ChartMode = "overlay" | "stacked";

/** Round tick positions (1-2-5 steps) inside [lo, hi]. */
export function niceTicks(lo: number, hi: number, target = 5): number[] {
  const span = hi - lo; if (!(span > 0) || !Number.isFinite(span)) return [lo];
  const raw = span / Math.max(1, target); const p = Math.pow(10, Math.floor(Math.log10(raw))); const f = raw / p;
  const step = (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p;
  const out: number[] = []; for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step) out.push(Number(v.toFixed(10)));
  return out;
}
const fmt = (v: number) => (Number.isFinite(v) ? String(Number(v.toPrecision(4))) : "—");
const M = { l: 46, r: 6, t: 4, b: 16 };

export interface CursorStats { min: number; max: number; mean: number; rms: number }
export function statsOf(vals: number[], i0: number, i1: number): CursorStats | null {
  let n = 0, mn = Infinity, mx = -Infinity, s = 0, s2 = 0;
  for (let i = Math.max(0, Math.min(i0, i1)); i <= Math.min(vals.length - 1, Math.max(i0, i1)); i++) { const v = vals[i]; if (!Number.isFinite(v)) continue; n++; if (v < mn) mn = v; if (v > mx) mx = v; s += v; s2 += v * v; }
  return n ? { min: mn, max: mx, mean: s / n, rms: Math.sqrt(s2 / n) } : null;
}

/** Measuring chart: time axis (seconds, 0 = now), value axes with ticks, wheel zoom, drag-select zoom, cursors A/B (click / Shift+click, arrow keys), overlay or stacked display. */
export function TimelineChart({ series, n, mode, hov, setHov, sampleDots, help }: { help?: boolean; series: ChartSeries[]; n: number; mode: ChartMode; hov: string | null; setHov(k: string | null): void; sampleDots?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 600, h: 120 });
  useEffect(() => { const el = box.current; if (!el) return; const ro = new ResizeObserver(() => setSize({ w: Math.max(80, el.clientWidth), h: Math.max(48, el.clientHeight) })); ro.observe(el); setSize({ w: Math.max(80, el.clientWidth), h: Math.max(48, el.clientHeight) }); return () => ro.disconnect(); }, []);
  const tFull0 = -(Math.max(n, 300) - 1) / TICK_HZ; // at least 6.8 s wide, so the axis has real ticks even with no signal
  const [view, setView] = useState<[number, number] | null>(null);
  const [cur, setCur] = useState<{ a: number | null; b: number | null }>({ a: null, b: null });
  const [hoverT, setHoverT] = useState<number | null>(null);
  const [sel, setSel] = useState<{ x0: number; x1: number } | null>(null);
  const drag = useRef<{ x: number; moved: boolean } | null>(null);
  const [v0, v1] = view ? [Math.max(tFull0, view[0]), Math.min(0, view[1])] : [tFull0, 0];
  const pw = size.w - M.l - M.r, ph = size.h - M.t - M.b;
  const xOf = (t: number) => M.l + ((t - v0) / (v1 - v0)) * pw;
  const tOf = (x: number) => v0 + ((x - M.l) / pw) * (v1 - v0);
  const idxOf = (t: number) => Math.max(0, Math.min(n - 1, Math.round(t * TICK_HZ + (n - 1))));
  const tOfIdx = (i: number) => (i - (n - 1)) / TICK_HZ;
  const i0 = Math.max(0, Math.floor(v0 * TICK_HZ + (n - 1))), i1 = Math.min(n - 1, Math.ceil(v1 * TICK_HZ + (n - 1)));
  const stride = Math.max(1, Math.ceil((i1 - i0 + 1) / Math.max(1, pw * 2)));
  const rangeOf = (s: ChartSeries): [number, number] => { let lo = Infinity, hi = -Infinity; for (let i = i0; i <= i1; i++) { const v = s.vals[i]; if (Number.isFinite(v)) { if (v < lo) lo = v; if (v > hi) hi = v; } } if (!Number.isFinite(lo)) return [0, 1]; if (hi === lo) { lo -= 0.5; hi += 0.5; } const pad = (hi - lo) * 0.06; return [lo - pad, hi + pad]; };
  const plain = series.filter((s) => !s.norm);
  const shared: [number, number] = (() => { let lo = Infinity, hi = -Infinity; for (const s of plain) { const [a, b] = rangeOf(s); if (a < lo) lo = a; if (b > hi) hi = b; } return Number.isFinite(lo) ? [Math.min(lo, 0), Math.max(hi, 1e-9)] : [0, 1]; })();
  const band = mode === "stacked" ? ph / Math.max(1, series.length) : ph;
  const geo = series.map((s, k): { y0: number; yOf(v: number): number; lo: number; hi: number } => {
    const [lo, hi] = mode === "stacked" || s.norm ? rangeOf(s) : shared; const top = M.t + (mode === "stacked" ? k * band : 0);
    return { y0: top, lo, hi, yOf: (v) => top + band - 2 - ((v - lo) / (hi - lo || 1)) * (band - 4) };
  });
  const pathOf = (s: ChartSeries, g: (typeof geo)[number]) => { let d = ""; let pen = false; for (let i = i0; i <= i1; i += stride) { const v = s.vals[i]; if (!Number.isFinite(v)) { pen = false; continue; } d += `${pen ? "L" : "M"}${xOf(tOfIdx(i)).toFixed(1)} ${g.yOf(v).toFixed(1)}`; pen = true; } return d; };
  const local = (e: { clientX: number }) => { const r = box.current!.getBoundingClientRect(); return e.clientX - r.left; };
  const clampT = (t: number) => Math.max(tFull0, Math.min(0, t));
  const zoomTo = (a: number, b: number) => { if (b - a < 3 / TICK_HZ) return; setView([Math.max(tFull0, a), Math.min(0, b)]); };
  const xt = niceTicks(v0, v1, Math.max(2, Math.floor(pw / 80)));
  const dec = (v1 - v0) < 2 ? 2 : (v1 - v0) < 20 ? 1 : 0;
  const A = cur.a !== null ? idxOf(cur.a) : null, B = cur.b !== null ? idxOf(cur.b) : null;
  const colour = (c: string) => c;
  const val = (s: ChartSeries, i: number | null) => (i === null ? NaN : s.vals[i] ?? NaN);
  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0, minHeight: 0 }}>
      <div style={{ display: "flex", gap: "var(--nb-space-2)", alignItems: "center", fontSize: "var(--nb-font-1)", color: "var(--nb-muted)", marginBottom: 2 }}>
        <button data-testid="chart-fit" disabled={!view} onClick={() => setView(null)} style={{ minHeight: "var(--nb-space-5)", padding: "0 var(--nb-space-2)", font: "inherit", cursor: view ? "pointer" : "default", background: "none", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: "var(--nb-radius-sm)", color: "inherit" }}>{tr("全体", "Fit")}</button>
        {help && <span>{tr("ホイール: 横に拡大縮小 / ドラッグ: 区間を拡大 / クリック: カーソル A、Shift+クリック: B / ダブルクリック: 全体", "Wheel: zoom time / drag: zoom to range / click: cursor A, Shift+click: B / double-click: fit")}</span>}
        {(A !== null || B !== null) && <button data-testid="chart-clear-cursors" onClick={() => setCur({ a: null, b: null })} style={{ font: "inherit", cursor: "pointer", background: "none", border: "none", color: "inherit" }}>{tr("カーソルを消す ×", "Clear cursors ×")}</button>}
      </div>
      <div ref={box} data-testid="chart" tabIndex={0} style={{ position: "relative", flex: 1, minHeight: 64, outline: "none" }}
        onWheel={(e) => { const x = local(e); const f = e.deltaY > 0 ? 1.25 : 0.8; const tc = tOf(x); const a = tc - (tc - v0) * f, b = tc + (v1 - tc) * f; if (f > 1 && (a <= tFull0 && b >= 0)) setView(null); else zoomTo(Math.max(tFull0, a), Math.min(0, b)); }}
        onPointerDown={(e) => { if (e.button !== 0) return; box.current?.focus(); (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); drag.current = { x: local(e), moved: false }; }}
        onPointerMove={(e) => { const x = local(e); setHoverT(clampT(tOf(x))); const d = drag.current; if (d) { if (!d.moved && Math.abs(x - d.x) < 4) return; d.moved = true; setSel({ x0: d.x, x1: x }); } }}
        onPointerLeave={() => setHoverT(null)}
        onPointerUp={(e) => { const d = drag.current; drag.current = null; setSel(null); if (!d) return; const x = local(e); if (d.moved) zoomTo(tOf(Math.min(d.x, x)), tOf(Math.max(d.x, x))); else if (e.shiftKey) setCur((c) => ({ ...c, b: tOfIdx(idxOf(tOf(x))) })); else setCur((c) => ({ ...c, a: tOfIdx(idxOf(tOf(x))) })); }}
        onDoubleClick={() => { setView(null); setCur({ a: null, b: null }); }}
        onKeyDown={(e) => { if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return; e.preventDefault(); const d = e.key === "ArrowLeft" ? -1 : 1; const k = e.shiftKey ? "b" : "a"; setCur((c) => { const base = c[k] !== null ? idxOf(c[k]!) : n - 1; return { ...c, [k]: tOfIdx(Math.max(0, Math.min(n - 1, base + d))) }; }); }}>
        <svg width={size.w} height={size.h} style={{ position: "absolute", inset: 0, display: "block", background: "var(--nb-bg)", borderRadius: "var(--nb-radius)", userSelect: "none" }}>
          <rect x={M.l} y={M.t} width={Math.max(0, pw)} height={Math.max(0, ph)} fill="none" stroke="var(--nb-line)" />
          {xt.map((t) => <g key={t}><line x1={xOf(t)} x2={xOf(t)} y1={M.t} y2={M.t + ph} stroke="var(--nb-line)" strokeOpacity={0.5} /><text x={xOf(t)} y={size.h - 3} textAnchor="middle" fontSize={10} fill="var(--nb-muted)">{t.toFixed(dec)} s</text></g>)}
          {mode === "overlay" && niceTicks(shared[0], shared[1], Math.max(2, Math.floor(ph / 28))).map((v) => { const y = M.t + band - 2 - ((v - shared[0]) / (shared[1] - shared[0] || 1)) * (band - 4); return <g key={v}><line x1={M.l} x2={M.l + pw} y1={y} y2={y} stroke="var(--nb-line)" strokeOpacity={0.5} /><text x={M.l - 4} y={y + 3} textAnchor="end" fontSize={10} fill="var(--nb-muted)">{fmt(v)}</text></g>; })}
          {mode === "stacked" && series.map((s, k) => <g key={s.key}>
            <line x1={M.l} x2={M.l + pw} y1={geo[k].y0 + band} y2={geo[k].y0 + band} stroke="var(--nb-line)" />
            <text x={M.l - 4} y={geo[k].y0 + 10} textAnchor="end" fontSize={9} fill="var(--nb-muted)">{fmt(geo[k].hi)}</text>
            <text x={M.l - 4} y={geo[k].y0 + band - 2} textAnchor="end" fontSize={9} fill="var(--nb-muted)">{fmt(geo[k].lo)}</text>
            <text x={M.l + 4} y={geo[k].y0 + 11} fontSize={10} fill={colour(s.color)}>{s.label}{s.unit ? ` (${s.unit})` : ""}</text></g>)}
          <clipPath id="tl-clip"><rect x={M.l} y={M.t} width={Math.max(0, pw)} height={Math.max(0, ph)} /></clipPath>
          <g clipPath="url(#tl-clip)">
            {series.map((s, k) => <g key={s.key}>
              <path data-testid="scope-trace" data-key={s.key} d={pathOf(s, geo[k])} fill="none" stroke={s.color} strokeWidth={hov === s.key ? 3 : 1.5} strokeDasharray={s.dash} strokeOpacity={hov && hov !== s.key ? 0.45 : 1} />
              <path d={pathOf(s, geo[k])} fill="none" stroke="transparent" strokeWidth={10} pointerEvents="stroke" onMouseEnter={() => setHov(s.key)} onMouseLeave={() => setHov(null)} />
              {(sampleDots ?? true) && pw / Math.max(1, i1 - i0) >= 6 && Array.from({ length: i1 - i0 + 1 }, (_, j) => i0 + j).map((i) => Number.isFinite(s.vals[i]) ? <circle key={i} cx={xOf(tOfIdx(i))} cy={geo[k].yOf(s.vals[i])} r={2} fill={s.color} /> : null)}
            </g>)}
            {[["A", A], ["B", B]].map(([name, i]) => i === null ? null : <g key={String(name)} data-testid={`cursor-${name}`}><line x1={xOf(tOfIdx(i as number))} x2={xOf(tOfIdx(i as number))} y1={M.t} y2={M.t + ph} stroke="var(--nb-fg)" strokeDasharray="4 3" /><text x={xOf(tOfIdx(i as number)) + 3} y={M.t + 10} fontSize={10} fill="var(--nb-fg)">{String(name)}</text></g>)}
            {hoverT !== null && !drag.current && <line x1={xOf(hoverT)} x2={xOf(hoverT)} y1={M.t} y2={M.t + ph} stroke="var(--nb-muted)" strokeOpacity={0.6} />}
            {sel && <rect x={Math.min(sel.x0, sel.x1)} y={M.t} width={Math.abs(sel.x1 - sel.x0)} height={ph} fill="var(--nb-accent)" fillOpacity={0.18} />}
          </g>
        </svg>
        {hoverT !== null && !drag.current && series.length > 0 && <div data-testid="chart-readout" style={{ position: "absolute", left: M.l + 6, top: M.t + 4, fontSize: "var(--nb-font-1)", padding: "var(--nb-border-w) var(--nb-space-2)", borderRadius: "var(--nb-radius-sm)", background: "var(--nb-panel)", border: "var(--nb-border-w) solid var(--nb-line)", pointerEvents: "none", fontVariantNumeric: "tabular-nums", maxHeight: ph - 8, overflow: "hidden" }}>
          <div style={{ color: "var(--nb-muted)" }}>t = {tOfIdx(idxOf(hoverT)).toFixed(3)} s</div>
          {series.slice(0, 8).map((s) => <div key={s.key} style={{ color: s.color }}>{s.label} = {fmt(val(s, idxOf(hoverT)))}{s.unit ? ` ${s.unit}` : ""}</div>)}
        </div>}
      </div>
      {(A !== null || B !== null) && <div data-testid="cursor-table" style={{ maxHeight: 110, overflow: "auto", fontSize: "var(--nb-font-1)", fontVariantNumeric: "tabular-nums", marginTop: 2 }}>
        <div style={{ color: "var(--nb-muted)" }}>{A !== null && <>A: t = {tOfIdx(A).toFixed(3)} s </>}{B !== null && <>B: t = {tOfIdx(B).toFixed(3)} s </>}{A !== null && B !== null && <b data-testid="cursor-dt" style={{ color: "var(--nb-fg)" }}>Δt = {(tOfIdx(B) - tOfIdx(A)).toFixed(3)} s{B !== A ? `（${fmt(1 / Math.abs(tOfIdx(B) - tOfIdx(A)))} Hz）` : ""}</b>}</div>
        <table style={{ borderCollapse: "collapse", width: "100%" }}><thead><tr style={{ color: "var(--nb-muted)", textAlign: "right" }}><th style={{ textAlign: "left" }}></th>{A !== null && <th>A</th>}{B !== null && <th>B</th>}{A !== null && B !== null && <><th>Δ (B−A)</th><th>min</th><th>max</th><th>mean</th><th>RMS</th></>}</tr></thead>
          <tbody>{series.map((s) => { const st = A !== null && B !== null ? statsOf(s.vals, A, B) : null; return <tr key={s.key} data-testid="cursor-row" style={{ textAlign: "right" }}><td style={{ textAlign: "left", color: s.color }}>{s.label}{s.unit ? ` (${s.unit})` : ""}</td>{A !== null && <td>{fmt(val(s, A))}</td>}{B !== null && <td>{fmt(val(s, B))}</td>}{A !== null && B !== null && <><td>{fmt(val(s, B) - val(s, A))}</td><td>{st ? fmt(st.min) : "—"}</td><td>{st ? fmt(st.max) : "—"}</td><td>{st ? fmt(st.mean) : "—"}</td><td>{st ? fmt(st.rms) : "—"}</td></>}</tr>; })}</tbody></table>
      </div>}
    </div>
  );
}
