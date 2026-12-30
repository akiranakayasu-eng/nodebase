// Graph editor for value tracks (After Effects / Blender style): the value-over-time curves of the tracks, keys you drag (time and value), and Bezier handles of the selected key's segment.
// Pure view over timeline-core: every change is ONE TimelineEdit on pointer-up (one undo step); while dragging only a local preview moves. Nothing outside the plot moves (STAB1: fixed height, fixed toolbar).
// グラフエディター: 値トラックのカーブ、キーのドラッグ（時刻と値）、選んだキーの区間のベジェハンドル。ドラッグ中は表示だけ動き、離したときに 1 回の編集（取り消し 1 回）。
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { sampleValue, easeAt, EASE_PRESETS, type Ease, type Keyframe, type TimelineEdit, type ValueTrack } from "../../timeline-core/src";
import { seriesPalette } from "./theme";
import { ActionButton, ChoiceButton } from "./Controls";
import { tr } from "./i18n";

export type GraphInterp = "linear" | "step" | "ease-in" | "ease-out" | "ease-in-out" | "custom";
/** What a key's segment looks like as a preset name. */
export function interpOf(k: Keyframe | undefined): GraphInterp {
  if (!k) return "linear"; if (k.interp === "step") return "step"; if (k.interp !== "bezier" || !k.ease) return "linear";
  for (const n of ["ease-in", "ease-out", "ease-in-out"] as const) if (EASE_PRESETS[n].every((x, i) => Math.abs(x - k.ease![i]) < 1e-6)) return n;
  return "custom";
}
/** The edit that gives a key the named interpolation. */
export function interpEdit(track: string, index: number, g: GraphInterp, keep?: Ease): TimelineEdit {
  if (g === "linear" || g === "step") return { type: "key", track, index, interp: g, ease: null };
  return { type: "key", track, index, interp: "bezier", ease: g === "custom" ? keep ?? [0.25, 0, 0.75, 1] : [...EASE_PRESETS[g]] as Ease };
}

const M = { l: 40, r: 8, t: 8, b: 18 };
/** Zoom a range [a, b] by `f` (> 1 = closer) keeping the point at fraction `k` (0..1) fixed. */
export function zoomRange(r: [number, number], f: number, k: number, minSpan: number): [number, number] { const span = r[1] - r[0], n = Math.max(minSpan, span / f), at = r[0] + span * k; return [at - n * k, at + n * (1 - k)]; }
/** Move a range by a fraction of its own span. */
export function panRange(r: [number, number], frac: number): [number, number] { const d = (r[1] - r[0]) * frac; return [r[0] + d, r[1] + d]; }
type Drag = { kind: "key"; track: string; index: number; t: number; v: number } | { kind: "h"; track: string; index: number; which: 1 | 2; ease: Ease };
export interface GraphEditorProps { tracks: ValueTrack[]; duration: number; time: number; selTrack: string; selKey: number; onSelect(track: string, index: number): void; onEdit(e: TimelineEdit): void; testId: string; height?: number }

export function GraphEditor({ tracks, duration, time, selTrack, selKey, onSelect, onEdit, testId, height = 180 }: GraphEditorProps) {
  const svg = useRef<SVGSVGElement>(null); const box = useRef<HTMLDivElement>(null); const [w, setW] = useState(480); const [only, setOnly] = useState<"all" | "sel">("all"); const [drag, setDrag] = useState<Drag | null>(null);
  const [vx, setVx] = useState<[number, number] | null>(null), [vy, setVy] = useState<[number, number] | null>(null); // zoomed windows (null = whole track / whole value range)
  useEffect(() => { const el = box.current; if (!el) return; const ro = new ResizeObserver(() => setW(Math.max(160, Math.round(el.clientWidth)))); ro.observe(el); setW(Math.max(160, Math.round(el.clientWidth))); return () => ro.disconnect(); }, []);
  const shown = tracks.filter((t) => t.keys.length && (only === "all" || t.id === selTrack));
  const live = (t: ValueTrack): ValueTrack => { // the track as it looks during a drag
    if (!drag || drag.track !== t.id) return t; const keys = t.keys.map((k, i) => i !== drag.index ? k : drag.kind === "key" ? { ...k, t: drag.t, v: drag.v } : { ...k, interp: "bezier" as const, ease: drag.ease }); return { ...t, keys };
  };
  const D = Math.max(0.001, duration);
  const [lo0, hi0] = useMemo(() => { let a = Infinity, b = -Infinity; for (const t of shown) { const lt = live(t); for (const k of lt.keys) { a = Math.min(a, k.v); b = Math.max(b, k.v); } for (let i = 0; i <= 48; i++) { const v = sampleValue(lt, (i / 48) * D); if (v !== undefined) { a = Math.min(a, v); b = Math.max(b, v); } } }
    if (!isFinite(a)) return [0, 1]; if (b - a < 1e-9) return [a - 1, b + 1]; const p = (b - a) * 0.1; return [a - p, b + p]; }, [shown.map((t) => t.keys.map((k) => `${k.t},${k.v},${k.interp},${k.ease}`).join(";")).join("|"), only, selTrack, D, drag]); // eslint-disable-line react-hooks/exhaustive-deps
  const pw = w - M.l - M.r, ph = height - M.t - M.b;
  const [t0, t1] = vx ?? [0, D], [lo, hi] = vy ?? [lo0, hi0], TS = t1 - t0;
  const X = (t: number) => M.l + ((t - t0) / TS) * pw, Y = (v: number) => M.t + (1 - (v - lo) / (hi - lo)) * ph; const T = (x: number) => t0 + ((x - M.l) / pw) * TS, V = (y: number) => lo + (1 - (y - M.t) / ph) * (hi - lo);
  const clip = `ge-clip-${useId().replace(/:/g, "")}`;
  const fitView = () => { setVx(null); setVy(null); };
  // Blender's Graph Editor: wheel = zoom both axes at the pointer, Ctrl+wheel = pan in time, Shift+wheel = pan in value, middle drag = pan, Ctrl+middle drag = zoom time and value separately, Home = view all.
  const nav = useRef({ t0, t1, lo, hi, pw, ph, D, lo0, hi0 }); nav.current = { t0, t1, lo, hi, pw, ph, D, lo0, hi0 };
  const mid = useRef<{ x: number; y: number; zoom: boolean } | null>(null);
  useEffect(() => { const el = svg.current; if (!el) return; const onWheel = (e: WheelEvent) => { e.preventDefault(); const n = nav.current, r = el.getBoundingClientRect(), kx = Math.min(1, Math.max(0, (e.clientX - r.left - M.l) / n.pw)), ky = Math.min(1, Math.max(0, 1 - (e.clientY - r.top - M.t) / n.ph)); const dy = e.deltaY || e.deltaX;
      if (e.ctrlKey && !e.metaKey) setVx(panRange([n.t0, n.t1], dy / 500)); else if (e.shiftKey) setVy(panRange([n.lo, n.hi], -dy / 500)); else { const f = Math.exp(-dy * 0.0015); setVx(zoomRange([n.t0, n.t1], f, kx, n.D / 500)); setVy(zoomRange([n.lo, n.hi], f, ky, (n.hi0 - n.lo0) / 500)); } };
    el.addEventListener("wheel", onWheel, { passive: false }); return () => el.removeEventListener("wheel", onWheel); }, []);

  const color = (id: string) => seriesPalette[Math.max(0, tracks.findIndex((t) => t.id === id)) % seriesPalette.length];
  const pt = (e: React.PointerEvent) => { const r = svg.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const start = (d: Drag) => (e: React.PointerEvent) => { e.stopPropagation(); (e.currentTarget as Element).setPointerCapture(e.pointerId); onSelect(d.track, d.index); setDrag(d); };
  const move = (e: React.PointerEvent) => { if (!drag) return; const { x, y } = pt(e); const tr0 = tracks.find((t) => t.id === drag.track); if (!tr0) return;
    if (drag.kind === "key") { const ks = tr0.keys; const lo_ = (ks[drag.index - 1]?.t ?? -Infinity) + 0.001, hi_ = (ks[drag.index + 1]?.t ?? Infinity) - 0.001; const k0 = ks[drag.index];
      let t = Math.min(Math.max(T(x), Math.max(0, lo_)), Math.min(D, hi_)), v = V(y); if (e.shiftKey) { if (Math.abs(x - X(k0.t)) > Math.abs(y - Y(k0.v))) v = k0.v; else t = k0.t; } setDrag({ ...drag, t: Math.round(t * 1000) / 1000, v: Math.round(v * 1000) / 1000 }); }
    else { const a = tr0.keys[drag.index], b = tr0.keys[drag.index + 1]; if (!a || !b) return; const dt = b.t - a.t, dv = b.v - a.v; const ex = Math.min(1, Math.max(0, (T(x) - a.t) / dt)), ey = Math.abs(dv) < 1e-9 ? 0 : (V(y) - a.v) / dv; const e2 = [...drag.ease] as Ease; if (drag.which === 1) { e2[0] = ex; e2[1] = ey; } else { e2[2] = ex; e2[3] = ey; } setDrag({ ...drag, ease: e2.map((q) => Math.round(q * 1000) / 1000) as Ease }); } };
  const end = () => { if (!drag) return; const d = drag; setDrag(null); const t0 = tracks.find((t) => t.id === d.track); const k = t0?.keys[d.index]; if (!k) return;
    if (d.kind === "key") { if (d.t !== k.t || d.v !== k.v) onEdit({ type: "key", track: d.track, index: d.index, t: d.t, v: d.v }); } else onEdit({ type: "key", track: d.track, index: d.index, interp: "bezier", ease: d.ease }); };
  const st = tracks.find((t) => t.id === selTrack); const sk = st?.keys[selKey]; const sel = st && sk ? interpOf(sk) : "linear";
  const dblAdd = (e: React.MouseEvent) => { if (!st) return; const r = svg.current!.getBoundingClientRect(); const t = Math.round(Math.min(D, Math.max(0, T(e.clientX - r.left))) * 1000) / 1000; onEdit({ type: "addKey", track: st.id, t, v: Math.round((sampleValue(st, t) ?? 0) * 1000) / 1000 }); };
  const curve = (t: ValueTrack) => { const lt = live(t); let d = ""; const N = Math.max(48, Math.round(pw / 4)); for (let i = 0; i <= N; i++) { const tt = t0 + (i / N) * TS; const v = sampleValue(lt, tt); if (v === undefined) continue; d += `${d ? "L" : "M"}${X(tt).toFixed(1)} ${Y(v).toFixed(1)}`; } return d; };
  const handle = sk?.interp === "bezier" && sk.ease && st?.keys[selKey + 1] ? (() => { const a = (drag?.kind === "key" && drag.track === st.id && drag.index === selKey ? { ...sk, t: drag.t, v: drag.v } : sk), b = st.keys[selKey + 1]; const e = drag?.kind === "h" && drag.track === st.id && drag.index === selKey ? drag.ease : sk.ease!; const dt = b.t - a.t, dv = b.v - a.v; return { a, b, e, p1: [X(a.t + e[0] * dt), Y(a.v + e[1] * dv)], p2: [X(a.t + e[2] * dt), Y(a.v + e[3] * dv)] } as const; })() : null;
  void easeAt;
  return <div data-testid={testId} style={{ display: "flex", flexDirection: "column", gap: "var(--nb-space-1)" }}>
    <div style={{ display: "flex", alignItems: "center", gap: "var(--nb-space-1)", minHeight: "var(--nb-ctl-h)" }}>
      <ChoiceButton<GraphInterp> value={sel} disabled={!sk} testId={`${testId}-interp`} width="9em" title={tr("選んだキーから次のキーまでの動き", "Motion from the selected key to the next")}
        options={[{ value: "linear", label: tr("直線", "Linear") }, { value: "ease-in", label: tr("ゆっくり始まる", "Ease in") }, { value: "ease-out", label: tr("ゆっくり終わる", "Ease out") }, { value: "ease-in-out", label: tr("始めと終わりがゆっくり", "Ease in-out") }, { value: "custom", label: tr("ベジェ（ハンドル）", "Bezier (handles)") }, { value: "step", label: tr("階段", "Step") }]}
        onChange={(g) => st && sk && onEdit(interpEdit(st.id, selKey, g, sk.ease))} />
      <ActionButton testId={`${testId}-apply-all`} disabled={!st || !sk} title={tr("この動きをこのトラックの全部のキーに使う", "Use this motion on every key of this track")} onClick={() => { if (!st || !sk) return; for (let i = 0; i < st.keys.length - 1; i++) onEdit(interpEdit(st.id, i, sel, sk.ease)); }}>{tr("全キーへ", "All keys")}</ActionButton>
      <ChoiceButton<"all" | "sel"> value={only} testId={`${testId}-show`} width="7em" title={tr("表示するトラック", "Tracks shown")} options={[{ value: "all", label: tr("全トラック", "All tracks") }, { value: "sel", label: tr("選択中のみ", "Selected only") }]} onChange={setOnly} />
      <span style={{ flex: 1 }} />
      <ActionButton testId={`${testId}-fit`} disabled={!vx && !vy} title={tr("全体表示（Home）", "View all (Home)")} onClick={fitView}>Fit</ActionButton>
      <span style={{ color: "var(--nb-muted)", fontSize: "var(--nb-font-1)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{tr("ダブルクリックでキー追加、Shift で縦横固定。ホイール=拡大縮小、Ctrl/Shift+ホイール=横/縦に移動、中ボタン=移動", "Double-click adds a key; Shift locks an axis. Wheel zooms, Ctrl/Shift+wheel pans time/value, middle button pans")}</span>
    </div>
    <div ref={box} style={{ height, overflow: "hidden", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: "var(--nb-radius-sm)" }}>
      <svg ref={svg} tabIndex={0} onKeyDown={(e) => { if (e.key === "Home") { e.preventDefault(); fitView(); } }} data-testid={`${testId}-plot`} width={w} height={height} onPointerDown={(e) => { if (e.button === 1) { e.preventDefault(); (e.currentTarget as Element).setPointerCapture(e.pointerId); mid.current = { x: e.clientX, y: e.clientY, zoom: e.ctrlKey }; } }} onPointerMove={(e) => { const m = mid.current; if (m) { const dx = e.clientX - m.x, dy = e.clientY - m.y; m.x = e.clientX; m.y = e.clientY; const n = nav.current; if (m.zoom) { setVx(zoomRange([n.t0, n.t1], Math.exp(dx * 0.006), 0.5, n.D / 500)); setVy(zoomRange([n.lo, n.hi], Math.exp(-dy * 0.006), 0.5, (n.hi0 - n.lo0) / 500)); } else { setVx(panRange([n.t0, n.t1], -dx / n.pw)); setVy(panRange([n.lo, n.hi], dy / n.ph)); } return; } move(e); }} onPointerUp={(e) => { if (mid.current) { mid.current = null; return; } end(); }} onPointerCancel={() => setDrag(null)} onDoubleClick={dblAdd} style={{ display: "block", touchAction: "none", userSelect: "none" }}>
        {[0, 0.25, 0.5, 0.75, 1].map((f) => <g key={f}><line x1={M.l} x2={w - M.r} y1={Y(lo + (hi - lo) * f)} y2={Y(lo + (hi - lo) * f)} stroke="var(--nb-line)" strokeWidth={0.5} /><text x={M.l - 4} y={Y(lo + (hi - lo) * f) + 3} textAnchor="end" fontSize={10} fill="var(--nb-muted)">{Number((lo + (hi - lo) * f).toFixed(2))}</text></g>)}
        {[0, 0.5, 1].map((f) => <text key={f} x={M.l + pw * f} y={height - 4} textAnchor={f === 0 ? "start" : f === 1 ? "end" : "middle"} fontSize={10} fill="var(--nb-muted)">{Number((t0 + TS * f).toFixed(2))} s</text>)}
        {time >= t0 && time <= t1 && <line x1={X(time)} x2={X(time)} y1={M.t} y2={M.t + ph} stroke="var(--nb-accent)" strokeWidth={1} />}
        <defs><clipPath id={clip}><rect x={M.l - 6} y={M.t - 6} width={pw + 12} height={ph + 12} /></clipPath></defs><g clipPath={`url(#${clip})`}>
        {shown.map((t) => <path key={t.id} d={curve(t)} fill="none" stroke={color(t.id)} strokeWidth={t.id === selTrack ? 2 : 1} opacity={t.id === selTrack || only === "sel" ? 1 : 0.65} />)}
        {handle && st && <g data-testid={`${testId}-handles`}>
          <line x1={X(handle.a.t)} y1={Y(handle.a.v)} x2={handle.p1[0]} y2={handle.p1[1]} stroke={color(st.id)} strokeWidth={1} /><line x1={X(handle.b.t)} y1={Y(handle.b.v)} x2={handle.p2[0]} y2={handle.p2[1]} stroke={color(st.id)} strokeWidth={1} />
          {([1, 2] as const).map((wh) => { const p = wh === 1 ? handle.p1 : handle.p2; return <g key={wh} onPointerDown={start({ kind: "h", track: st.id, index: selKey, which: wh, ease: handle.e })} style={{ cursor: "grab" }}><circle data-testid={`${testId}-h${wh}`} cx={p[0]} cy={p[1]} r={12} fill="transparent" /><rect x={p[0] - 4} y={p[1] - 4} width={8} height={8} fill="var(--nb-bg)" stroke={color(st.id)} strokeWidth={1.5} /></g>; })}
        </g>}
        {shown.map((t) => t.keys.map((k, i) => { const d = drag?.kind === "key" && drag.track === t.id && drag.index === i ? drag : null; const x = X(d ? d.t : k.t), y = Y(d ? d.v : k.v); const isSel = t.id === selTrack && i === selKey;
          return <g key={`${t.id}:${i}`} onPointerDown={start({ kind: "key", track: t.id, index: i, t: k.t, v: k.v })} style={{ cursor: "grab" }}><circle data-testid={`${testId}-key-${t.id}-${i}`} data-x={x.toFixed(1)} data-y={y.toFixed(1)} cx={x} cy={y} r={12} fill="transparent" /><circle cx={x} cy={y} r={isSel ? 5 : 3.5} fill={isSel ? color(t.id) : "var(--nb-bg)"} stroke={color(t.id)} strokeWidth={1.5} pointerEvents="none" /></g>; }))}
        </g>
      </svg>
    </div>
  </div>;
}
