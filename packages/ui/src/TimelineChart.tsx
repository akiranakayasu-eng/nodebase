import { useEffect, useRef, useState } from "react";
import { tr } from "./i18n";
import { ActionButton } from "./Controls";
import { HeatChart } from "./HeatChart";
import { niceTicks, statsOf, foldByPeriod, robustRange, powerSpectrum, peaks } from "../../analysis/src";

export const TICK_HZ = 44;
/** One drawn line: its values per sample (oldest first, NaN = no sample), colour and label. `norm` = drawn normalised to its own range (a parameter among channels). */
export interface ChartSeries { key: string; label: string; color: string; vals: number[]; unit?: string; norm?: boolean; dash?: string }
export type ChartMode = "overlay" | "stacked" | "fold" | "heat" | "spectrum";

const fmt = (v: number) => (Number.isFinite(v) ? String(Number(v.toPrecision(4))) : "—");
const M = { l: 46, r: 6, t: 4, b: 16 };

/** Measuring chart: time axis (seconds, 0 = now), value axes with ticks, wheel zoom, drag-select zoom, cursors A/B (click / Shift+click, arrow keys), overlay or stacked display. */
function MeasureChart({ series, n, mode, hov, setHov, sampleDots, help, period, robust, compact }: { compact?: boolean; robust?: boolean; period?: number; help?: boolean; series: ChartSeries[]; n: number; mode: "overlay" | "stacked"; hov: string | null; setHov(k: string | null): void; sampleDots?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = box.current; if (!el) return; const stop = (e: WheelEvent) => e.preventDefault(); el.addEventListener("wheel", stop, { passive: false }); return () => el.removeEventListener("wheel", stop); }, []); // the wheel zooms the chart: never let it scroll the page or swipe back (Shift + wheel is a horizontal scroll to the browser)
  const [size, setSize] = useState({ w: 600, h: 120 });
  useEffect(() => { const el = box.current; if (!el) return; const ro = new ResizeObserver(() => setSize({ w: Math.max(80, el.clientWidth), h: Math.max(48, el.clientHeight) })); ro.observe(el); setSize({ w: Math.max(80, el.clientWidth), h: Math.max(48, el.clientHeight) }); return () => ro.disconnect(); }, []);
  const tFull0 = -(Math.max(n, 300) - 1) / TICK_HZ; // at least 6.8 s wide, so the axis has real ticks even with no signal
  const [view, setView] = useState<[number, number] | null>(null);
  const [yv, setYv] = useState<[number, number] | null>(null); // manual vertical range (Shift + wheel; overlay mode)
  const [cur, setCur] = useState<{ a: number | null; b: number | null }>({ a: null, b: null });
  const [hoverT, setHoverT] = useState<number | null>(null);
  const [sel, setSel] = useState<{ x0: number; x1: number } | null>(null);
  const drag = useRef<{ x: number; moved: boolean } | null>(null);
  const pan = useRef<{ x: number; v0: number; v1: number } | null>(null); // middle-button drag moves the zoomed view sideways
  const [v0, v1] = view ? [Math.max(tFull0, view[0]), Math.min(0, view[1])] : [tFull0, 0];
  const pw = size.w - M.l - M.r, ph = size.h - M.t - M.b;
  const xOf = (t: number) => M.l + ((t - v0) / (v1 - v0)) * pw;
  const tOf = (x: number) => v0 + ((x - M.l) / pw) * (v1 - v0);
  const idxOf = (t: number) => Math.max(0, Math.min(n - 1, Math.round(t * TICK_HZ + (n - 1))));
  const tOfIdx = (i: number) => (i - (n - 1)) / TICK_HZ;
  const i0 = Math.max(0, Math.floor(v0 * TICK_HZ + (n - 1))), i1 = Math.min(n - 1, Math.ceil(v1 * TICK_HZ + (n - 1)));
  const stride = Math.max(1, Math.ceil((i1 - i0 + 1) / Math.max(1, pw * 2)));
  const rangeOf = (s: ChartSeries): [number, number] => { const rr = robust ? robustRange(s.vals, i0, i1) : null; if (rr) { return rr[1] - rr[0] < 1e-12 ? [rr[0] - 0.5, rr[1] + 0.5] : rr; } let lo = Infinity, hi = -Infinity; for (let i = i0; i <= i1; i++) { const v = s.vals[i]; if (Number.isFinite(v)) { if (v < lo) lo = v; if (v > hi) hi = v; } } if (!Number.isFinite(lo)) return [0, 1]; if (hi === lo) { lo -= 0.5; hi += 0.5; } const pad = (hi - lo) * 0.06; return [lo - pad, hi + pad]; };
  const plain = series.filter((s) => !s.norm);
  const shared0: [number, number] = (() => { let lo = Infinity, hi = -Infinity; for (const s of plain) { const [a, b] = rangeOf(s); if (a < lo) lo = a; if (b > hi) hi = b; } return Number.isFinite(lo) ? [Math.min(lo, 0), Math.max(hi, 1e-9)] : [0, 1]; })();
  const shared: [number, number] = yv && mode === "overlay" ? yv : shared0;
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
    <div style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0, minHeight: 0, position: "relative" }}>
      {/* low panel: no Fit row; the Fit button / cursor clear float over the chart's top-left, and only while there is something to reset */}
      {(!compact || view || yv || A !== null || B !== null) && <div style={{ display: "flex", gap: "var(--nb-space-2)", alignItems: "center", fontSize: "var(--nb-font-1)", color: "var(--nb-muted)", ...(compact ? { position: "absolute", top: 2, left: 2, zIndex: 5 } : { marginBottom: 2 }) }}>
        <ActionButton testId="chart-fit" disabled={!view && !yv} onClick={() => { setView(null); setYv(null); }} title={tr("全体を表示（縦横ともに戻す）", "Show everything (resets both axes)")}>{tr("全体", "Fit")}</ActionButton>
        {help && <span>{tr("ホイール: 横に拡大縮小 / ドラッグ: 区間を拡大 / クリック: カーソル A、Shift+クリック: B / ダブルクリック: 全体", "Wheel: zoom time / drag: zoom to range / click: cursor A, Shift+click: B / double-click: fit")}</span>}
        {(A !== null || B !== null) && <button data-testid="chart-clear-cursors" onClick={() => setCur({ a: null, b: null })} style={{ font: "inherit", cursor: "pointer", background: "none", border: "none", color: "inherit" }}>{tr("カーソルを消す ×", "Clear cursors ×")}</button>}
      </div>}
      <div ref={box} data-testid="chart" tabIndex={0} style={{ position: "relative", flex: 1, minHeight: 64, outline: "none", overscrollBehavior: "none" }}
        onWheel={(e) => { if (e.shiftKey && mode === "overlay") { const r = box.current!.getBoundingClientRect(); const v = shared[0] + ((M.t + band - 2 - (e.clientY - r.top)) / Math.max(1, band - 4)) * (shared[1] - shared[0]); const f = (e.deltaY || e.deltaX) > 0 ? 1.25 : 0.8; setYv([v - (v - shared[0]) * f, v + (shared[1] - v) * f]); return; } const x = local(e); const f = e.deltaY > 0 ? 1.25 : 0.8; const tc = tOf(x); const a = tc - (tc - v0) * f, b = tc + (v1 - tc) * f; if (f > 1 && (a <= tFull0 && b >= 0)) setView(null); else zoomTo(Math.max(tFull0, a), Math.min(0, b)); }}
        onPointerDown={(e) => { if (e.button === 1) { e.preventDefault(); (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); pan.current = { x: local(e), v0, v1 }; return; } if (e.button !== 0) return; box.current?.focus(); (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); drag.current = { x: local(e), moved: false }; }}
        onPointerMove={(e) => { const x = local(e); const pn = pan.current; if (pn) { const w = pn.v1 - pn.v0; const a = Math.max(tFull0, Math.min(-w, pn.v0 - ((x - pn.x) / Math.max(1, pw)) * w)); setView(w >= -tFull0 - 1e-9 ? null : [a, a + w]); return; } setHoverT(clampT(tOf(x))); const d = drag.current; if (d) { if (!d.moved && Math.abs(x - d.x) < 4) return; d.moved = true; setSel({ x0: d.x, x1: x }); } }}
        onPointerLeave={() => setHoverT(null)}
        onPointerUp={(e) => { pan.current = null; const d = drag.current; drag.current = null; setSel(null); if (!d) return; const x = local(e); if (d.moved) zoomTo(tOf(Math.min(d.x, x)), tOf(Math.max(d.x, x))); else if (e.shiftKey) setCur((c) => ({ ...c, b: tOfIdx(idxOf(tOf(x))) })); else setCur((c) => ({ ...c, a: tOfIdx(idxOf(tOf(x))) })); }}
        onDoubleClick={() => { setYv(null); setView(null); setCur({ a: null, b: null }); }}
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
            {period && period * TICK_HZ >= 3 ? Array.from({ length: Math.min(200, Math.floor(-v0 / period) + 1) }, (_, k) => -k * period).filter((t) => t >= v0 && t <= v1 && t !== 0).map((t, k) => <line key={`per${k}`} data-testid="period-mark" x1={xOf(t)} x2={xOf(t)} y1={M.t} y2={M.t + ph} stroke="var(--nb-accent)" strokeOpacity={0.55} strokeDasharray="2 3" />) : null}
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
      {view && <Panner series={series} n={n} tFull0={tFull0} v0={v0} v1={v1} onMove={(c) => { const w = v1 - v0; const a = Math.max(tFull0, Math.min(-w, c - w / 2)); setView([a, a + w]); }} />}
      {(A !== null || B !== null) && <div data-testid="cursor-table" style={{ maxHeight: 110, overflow: "auto", fontSize: "var(--nb-font-1)", fontVariantNumeric: "tabular-nums", marginTop: 2 }}>
        <div style={{ color: "var(--nb-muted)" }}>{A !== null && <>A: t = {tOfIdx(A).toFixed(3)} s </>}{B !== null && <>B: t = {tOfIdx(B).toFixed(3)} s </>}{A !== null && B !== null && <b data-testid="cursor-dt" style={{ color: "var(--nb-fg)" }}>Δt = {(tOfIdx(B) - tOfIdx(A)).toFixed(3)} s{B !== A ? `（${fmt(1 / Math.abs(tOfIdx(B) - tOfIdx(A)))} Hz）` : ""}</b>}</div>
        <table style={{ borderCollapse: "collapse", width: "100%" }}><thead><tr style={{ color: "var(--nb-muted)", textAlign: "right" }}><th style={{ textAlign: "left" }}></th>{A !== null && <th>A</th>}{B !== null && <th>B</th>}{A !== null && B !== null && <><th>Δ (B−A)</th><th>min</th><th>max</th><th>mean</th><th>RMS</th></>}</tr></thead>
          <tbody>{series.map((s) => { const st = A !== null && B !== null ? statsOf(s.vals, A, B) : null; return <tr key={s.key} data-testid="cursor-row" style={{ textAlign: "right" }}><td style={{ textAlign: "left", color: s.color }}>{s.label}{s.unit ? ` (${s.unit})` : ""}</td>{A !== null && <td>{fmt(val(s, A))}</td>}{B !== null && <td>{fmt(val(s, B))}</td>}{A !== null && B !== null && <><td>{fmt(val(s, B) - val(s, A))}</td><td>{st ? fmt(st.min) : "—"}</td><td>{st ? fmt(st.max) : "—"}</td><td>{st ? fmt(st.mean) : "—"}</td><td>{st ? fmt(st.rms) : "—"}</td></>}</tr>; })}</tbody></table>
      </div>}
    </div>
  );
}

/** Overview strip (panner): the whole recording in miniature; the box is what the chart shows. Click or drag to move it. */
function Panner({ series, n, tFull0, v0, v1, onMove }: { series: ChartSeries[]; n: number; tFull0: number; v0: number; v1: number; onMove(centre: number): void }) {
  const W = 1000, H = 28; const s0 = series[0]; const xs = (t: number) => ((t - tFull0) / (0 - tFull0 || 1)) * W;
  const rr = s0 ? robustRange(s0.vals, 0, n - 1, 0, 1, 0.05) : null; const [lo, hi] = rr ?? [0, 1];
  const step = Math.max(1, Math.ceil(n / 400)); let d = ""; if (s0) for (let i = 0; i < n; i += step) { const v = s0.vals[i]; if (!Number.isFinite(v)) continue; d += `${d ? "L" : "M"}${xs((i - (n - 1)) / TICK_HZ).toFixed(1)} ${(H - 2 - ((v - lo) / (hi - lo || 1)) * (H - 4)).toFixed(1)}`; }
  const at = (e: React.PointerEvent) => { const r = (e.currentTarget as HTMLElement).getBoundingClientRect(); onMove(tFull0 + ((e.clientX - r.left) / r.width) * (0 - tFull0)); };
  return <div data-testid="panner" onPointerDown={(e) => { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); at(e); }} onPointerMove={(e) => { if (e.buttons) at(e); }} title={tr("全体の帯：枠をドラッグして表示範囲を動かす", "Overview: drag the box to move the visible range")} style={{ flex: "0 0 auto", height: "calc(var(--nb-space-5) + var(--nb-space-1))", marginTop: "var(--nb-space-1)", touchAction: "none", cursor: "ew-resize" }}>
    <svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ display: "block", background: "var(--nb-bg)", borderRadius: "var(--nb-radius-sm)" }}>
      <path d={d} fill="none" stroke={s0?.color ?? "var(--nb-muted)"} strokeWidth={1} vectorEffect="non-scaling-stroke" />
      <rect x={xs(v0)} y={0} width={Math.max(2, xs(v1) - xs(v0))} height={H} fill="var(--nb-accent)" fillOpacity={0.2} stroke="var(--nb-accent)" vectorEffect="non-scaling-stroke" />
    </svg></div>;
}

/** Period overlay: every whole cycle cut at the same trigger (rising crossing of the mean) and drawn on top of each other (newest brightest), plus the mean cycle. */
function FoldChart({ series, period, hov, setHov, robust }: { series: ChartSeries[]; period?: number; hov: string | null; setHov(k: string | null): void; robust?: boolean }) {
  const box = useRef<HTMLDivElement>(null); const [size, setSize] = useState({ w: 600, h: 120 });
  useEffect(() => { const el = box.current; if (!el) return; const ro = new ResizeObserver(() => setSize({ w: Math.max(80, el.clientWidth), h: Math.max(48, el.clientHeight) })); ro.observe(el); setSize({ w: Math.max(80, el.clientWidth), h: Math.max(48, el.clientHeight) }); return () => ro.disconnect(); }, []);
  const pw = size.w - M.l - M.r, ph = size.h - M.t - M.b;
  const folded = period ? series.map((s) => ({ s, f: foldByPeriod(s.vals, period * TICK_HZ) })) : [];
  const ok = folded.filter((x) => x.f); const all = ok.flatMap((x) => x.f!.cycles.flat());
  const rr = robust ? robustRange(all) : null; let lo = rr ? rr[0] : Math.min(...all.filter(Number.isFinite)), hi = rr ? rr[1] : Math.max(...all.filter(Number.isFinite)); if (!Number.isFinite(lo) || !Number.isFinite(hi)) { lo = 0; hi = 1; } if (hi === lo) { lo -= 0.5; hi += 0.5; }
  const xOf = (j: number, pts: number) => M.l + (j / Math.max(1, pts - 1)) * pw, yOf = (v: number) => M.t + ph - 2 - ((v - lo) / (hi - lo)) * (ph - 4);
  const path = (row: number[]) => { let d = "", pen = false; row.forEach((v, j) => { if (!Number.isFinite(v)) { pen = false; return; } d += `${pen ? "L" : "M"}${xOf(j, row.length).toFixed(1)} ${yOf(v).toFixed(1)}`; pen = true; }); return d; };
  const xt = period ? niceTicks(0, period, Math.max(2, Math.floor(pw / 80))) : [];
  return <div style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0, minHeight: 0 }}>
    <div ref={box} data-testid="chart" style={{ position: "relative", flex: 1, minHeight: 64 }}>
      <svg width={size.w} height={size.h} style={{ position: "absolute", inset: 0, display: "block", background: "var(--nb-bg)", borderRadius: "var(--nb-radius)" }}>
        <rect x={M.l} y={M.t} width={Math.max(0, pw)} height={Math.max(0, ph)} fill="none" stroke="var(--nb-line)" />
        {xt.map((t) => <g key={t}><line x1={M.l + (t / (period || 1)) * pw} x2={M.l + (t / (period || 1)) * pw} y1={M.t} y2={M.t + ph} stroke="var(--nb-line)" strokeOpacity={0.5} /><text x={M.l + (t / (period || 1)) * pw} y={size.h - 3} textAnchor="middle" fontSize={10} fill="var(--nb-muted)">{t.toFixed(2)} s</text></g>)}
        {niceTicks(lo, hi, Math.max(2, Math.floor(ph / 28))).map((v) => <g key={v}><line x1={M.l} x2={M.l + pw} y1={yOf(v)} y2={yOf(v)} stroke="var(--nb-line)" strokeOpacity={0.5} /><text x={M.l - 4} y={yOf(v) + 3} textAnchor="end" fontSize={10} fill="var(--nb-muted)">{fmt(v)}</text></g>)}
        <clipPath id="fold-clip"><rect x={M.l} y={M.t} width={Math.max(0, pw)} height={Math.max(0, ph)} /></clipPath>
        <g clipPath="url(#fold-clip)">{ok.map(({ s, f }) => <g key={s.key} onMouseEnter={() => setHov(s.key)} onMouseLeave={() => setHov(null)}>
          {f!.cycles.map((c, k) => <path key={k} data-testid="fold-cycle" d={path(c)} fill="none" stroke={s.color} strokeWidth={1} strokeOpacity={(hov && hov !== s.key ? 0.1 : 1) * Math.max(0.12, 0.7 - k * 0.07)} />)}
          <path data-testid="fold-mean" d={path(f!.mean)} fill="none" stroke={s.color} strokeWidth={hov === s.key ? 3.5 : 2.5} strokeDasharray={s.dash} />
        </g>)}</g>
      </svg>
      {ok.length === 0 && <div data-testid="fold-empty" style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", color: "var(--nb-muted)", fontSize: "var(--nb-font-1)", textAlign: "center", padding: "var(--nb-space-3)" }}>{tr("周期が見つかりません（周期のある線を選ぶか、しばらく待つ）", "No period found yet (pick a periodic line or wait a moment)")}</div>}
    </div>
    <div style={{ flex: "0 0 auto", color: "var(--nb-muted)", fontSize: "var(--nb-font-1)", marginTop: "var(--nb-space-1)" }}>{tr("周期ごとの重ね描き：立ち上がり（平均値を上向きに横切る点）にそろえ、太線＝全周期の平均、細線＝各周期（新しいほど濃い）", "Period overlay: aligned at the rising crossing of the mean; thick = mean of all cycles, thin = each cycle (newer = darker)")}</div>
  </div>;
}

/** Frequency view: amplitude spectrum (FFT, Hann window, mean removed) of the latest samples of each line, with its strongest peaks labelled. */
function SpectrumChart({ series, hov, setHov }: { series: ChartSeries[]; hov: string | null; setHov(k: string | null): void }) {
  const box = useRef<HTMLDivElement>(null); const [size, setSize] = useState({ w: 600, h: 120 });
  useEffect(() => { const el = box.current; if (!el) return; const ro = new ResizeObserver(() => setSize({ w: Math.max(80, el.clientWidth), h: Math.max(48, el.clientHeight) })); ro.observe(el); setSize({ w: Math.max(80, el.clientWidth), h: Math.max(48, el.clientHeight) }); return () => ro.disconnect(); }, []);
  const pw = size.w - M.l - M.r, ph = size.h - M.t - M.b;
  const sp = series.map((s) => ({ s, sp: powerSpectrum(s.vals, TICK_HZ) })).filter((x) => x.sp);
  const nyq = TICK_HZ / 2; const top = Math.max(1e-9, ...sp.flatMap((x) => x.sp!.mag.slice(1))) * 1.1; // the DC bin is removed with the mean, so skip it
  const xOf = (f: number) => M.l + (f / nyq) * pw, yOf = (v: number) => M.t + ph - 2 - (v / top) * (ph - 4);
  const info = sp.length ? `${sp[0].sp!.n} ${tr("点", "samples")} · ${(TICK_HZ / sp[0].sp!.n).toFixed(2)} Hz/bin` : "";
  return <div style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0, minHeight: 0 }}>
    <div ref={box} data-testid="chart" style={{ position: "relative", flex: 1, minHeight: 64 }}>
      <svg width={size.w} height={size.h} style={{ position: "absolute", inset: 0, display: "block", background: "var(--nb-bg)", borderRadius: "var(--nb-radius)" }}>
        <rect x={M.l} y={M.t} width={Math.max(0, pw)} height={Math.max(0, ph)} fill="none" stroke="var(--nb-line)" />
        {niceTicks(0, nyq, Math.max(2, Math.floor(pw / 70))).map((f) => <g key={f}><line x1={xOf(f)} x2={xOf(f)} y1={M.t} y2={M.t + ph} stroke="var(--nb-line)" strokeOpacity={0.5} /><text x={xOf(f)} y={size.h - 3} textAnchor="middle" fontSize={10} fill="var(--nb-muted)">{f} Hz</text></g>)}
        {niceTicks(0, top, Math.max(2, Math.floor(ph / 28))).map((v) => <g key={v}><line x1={M.l} x2={M.l + pw} y1={yOf(v)} y2={yOf(v)} stroke="var(--nb-line)" strokeOpacity={0.5} /><text x={M.l - 4} y={yOf(v) + 3} textAnchor="end" fontSize={10} fill="var(--nb-muted)">{fmt(v)}</text></g>)}
        <clipPath id="spec-clip"><rect x={M.l} y={M.t} width={Math.max(0, pw)} height={Math.max(0, ph)} /></clipPath>
        <g clipPath="url(#spec-clip)">{sp.map(({ s, sp: z }) => { const m = z!.mag; const d = m.map((v, k) => `${k ? "L" : "M"}${xOf(z!.freqs[k]).toFixed(1)} ${yOf(k === 0 ? 0 : v).toFixed(1)}`).join(""); const pk = peaks(m.slice(1), { minProminence: top * 0.08, minDistance: 2 }).slice(0, 3).map((i) => i + 1);
          return <g key={s.key} onMouseEnter={() => setHov(s.key)} onMouseLeave={() => setHov(null)}>
            <path data-testid="spectrum-trace" data-key={s.key} d={d} fill="none" stroke={s.color} strokeWidth={hov === s.key ? 3 : 1.5} strokeDasharray={s.dash} />
            {pk.map((i) => <g key={i} data-testid="spectrum-peak"><circle cx={xOf(z!.freqs[i])} cy={yOf(m[i])} r={3} fill={s.color} /><text x={xOf(z!.freqs[i]) + 5} y={yOf(m[i]) - 4} fontSize={10} fill={s.color}>{z!.freqs[i].toFixed(2)} Hz · {fmt(m[i])}</text></g>)}
          </g>; })}</g>
      </svg>
      {sp.length === 0 && <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", color: "var(--nb-muted)", fontSize: "var(--nb-font-1)" }}>{tr("データがたまるまで待ってください（8 点以上）", "Wait for data (8 samples or more)")}</div>}
    </div>
    <div style={{ flex: "0 0 auto", color: "var(--nb-muted)", fontSize: "var(--nb-font-1)", marginTop: "var(--nb-space-1)" }} data-testid="spectrum-help">{tr("周波数スペクトル（FFT）：横 = 周波数、縦 = 振幅（振幅 1 の正弦波が 1）。強い山を 3 つまで表示。", "Frequency spectrum (FFT): x = frequency, y = amplitude (a sine of amplitude 1 reads 1). The three strongest peaks are labelled.")} {info}</div>
  </div>;
}

export function TimelineChart(p: { compact?: boolean; series: ChartSeries[]; n: number; mode: ChartMode; hov: string | null; setHov(k: string | null): void; sampleDots?: boolean; help?: boolean; period?: number; robust?: boolean; wide?: Float32Array[]; span?: number }) {
  if (p.mode === "spectrum") return <SpectrumChart series={p.series} hov={p.hov} setHov={p.setHov} />;
  if (p.mode === "heat" && p.wide && p.wide.length) return <HeatChart rows={p.wide} span={p.span ?? p.wide.length} />;
  return p.mode === "fold" ? <FoldChart series={p.series} period={p.period} hov={p.hov} setHov={p.setHov} robust={p.robust} /> : <MeasureChart {...p} mode={p.mode === "stacked" ? "stacked" : "overlay"} />;
}
