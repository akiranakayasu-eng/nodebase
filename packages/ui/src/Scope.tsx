import { tr, useLang } from "./i18n";
import { useState } from "react";
import type { DebugInfo } from "./DebugPanel";
import { seriesPalette, channelPalette, layoutPx } from "./theme";

export const SCOPE_LEN = 300;
/** One colour per parameter row (same colour for its name bar, value and keys), so rows can be told apart at a glance. */
const PALETTE = seriesPalette;
/** Bottom panel: time ruler and a scope of the selected node's first output (mean of the bundle) over the last ~7 s. */
/** One parameter of the selected node: its current value and, when automated, its keys `[time(s), value]`. */
export interface ScopeRow { id: string; label: string; values: number[][]; params: ScopeParam[]; extra?: ScopeExtra[]; onSetParam?(name: string, value: unknown): void; onMoveKey?(name: string, index: number, time: number): void }
export const SCOPE_MAX_ROWS = 8;
/** Channels kept per node (shown 8 at a time: 1–8, 9–16). */
export const SCOPE_MAX_CH = 16;
const PAGE = 8;
/** A parameter the user chose to draw on the Timeline (its value over time). */
export interface ScopeExtra { key: string; label: string; values: number[] }
const COLOR_KEY = "nodebase-scope-colors";
const loadColors = (): Record<string, string> => { try { return JSON.parse(localStorage.getItem(COLOR_KEY) ?? "{}") as Record<string, string>; } catch { return {}; } };
export interface ScopeParam { name: string; value: unknown; keys?: [number, number][] }

function ScopeOne({ values, label, info, fill, params = [], extra = [], onSetParam, onMoveKey }: { values: number[][]; label: string; info: DebugInfo; fill?: boolean; extra?: ScopeExtra[]; params?: ScopeParam[]; onSetParam?(name: string, value: unknown): void; onMoveKey?(name: string, index: number, time: number): void }) {
  useLang();
  const [hidden, setHidden] = useState<Set<string>>(new Set()); // parameters whose row is switched off (per name; it is a view setting, not part of the graph)
  const W = 900, H = 90;
  const chs = values[0]?.length ?? 0;
  const [page, setPage] = useState(0); // channels 1–8 (0), 9–16 (1)
  const pages = Math.max(1, Math.ceil(Math.min(chs, SCOPE_MAX_CH) / PAGE)); const pg = Math.min(page, pages - 1);
  const [off, setOff] = useState<Set<string>>(new Set()); // legend entries switched off (a view setting, not part of the graph)
  const [colors, setColors] = useState<Record<string, string>>(loadColors);
  const [hov, setHov] = useState<string | null>(null);
  const setColor = (k: string, c: string) => setColors((m) => { const n = { ...m, [k]: c }; try { localStorage.setItem(COLOR_KEY, JSON.stringify(n)); } catch { /* private mode */ } return n; });
  type Series = { key: string; label: string; color: string; get(i: number): number; norm?: [number, number] };
  const series: Series[] = [];
  for (let c = pg * PAGE; c < Math.min(chs, (pg + 1) * PAGE); c++) series.push({ key: `ch${c + 1}`, label: `ch${c + 1}`, color: colors[`ch${c + 1}`] ?? channelPalette[c % channelPalette.length], get: (i) => values[i]?.[c] ?? 0 });
  extra.forEach((x, xi) => { const lo2 = Math.min(...x.values), hi2 = Math.max(...x.values); series.push({ key: x.key, label: x.label, color: colors[x.key] ?? seriesPalette[xi % seriesPalette.length], get: (i) => x.values[i] ?? 0, norm: [lo2, hi2] }); });
  const shown = series.filter((x) => !off.has(x.key));
  const chVals = shown.filter((x) => !x.norm).flatMap((x) => values.map((_, i) => x.get(i)));
  const lo = Math.min(...chVals, 0), hi = Math.max(...chVals, 1e-9), span = hi - lo || 1;
  const yOf = (x: Series, v: number) => x.norm ? H - 6 - (x.norm[1] > x.norm[0] ? (v - x.norm[0]) / (x.norm[1] - x.norm[0]) : 0.5) * (H - 12) : H - 6 - ((v - lo) / span) * (H - 12);
  const line = (x: Series) => values.map((_, i) => `${(i / (SCOPE_LEN - 1)) * W},${yOf(x, x.get(i))}`).join(" ");
  const cur = (x: Series) => Number((x.get(Math.max(0, (values.length || 1) - 1))).toFixed(3));
  const click = (k: string, e: React.MouseEvent) => setOff((o) => { const all = series.map((x) => x.key);
    if (e.altKey) { const onlyThis = all.every((x) => (x === k ? !o.has(x) : o.has(x))); return new Set(onlyThis ? [] : all.filter((x) => x !== k)); } // Alt+click: only this one (again: show all)
    const n = new Set(o); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const hovS = series.find((x) => x.key === hov);
  const sec = info.ticks / 44;
  return (
    <div data-testid="scope" style={{ padding: "var(--nb-space-2) var(--nb-space-3)", color: "var(--nb-fg)", ...(fill ? { height: "100%", boxSizing: "border-box", display: "flex", flexDirection: "column", overflow: "auto" } : {}) }}>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
        <span style={{ display: "flex", alignItems: "center" }}><b>{tr("タイムライン", "Timeline")}</b>
          {pages > 1 && <div style={{ display: "flex", gap: 4, marginLeft: 8 }}>{Array.from({ length: pages }, (_, i) => <button key={i} data-testid={`legend-page-${i}`} aria-pressed={pg === i} onClick={() => setPage(i)} style={{ padding: "0 var(--nb-space-2)", font: "inherit", cursor: "pointer", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: "var(--nb-radius-sm)", background: pg === i ? "var(--nb-accent)" : "transparent", color: pg === i ? "var(--nb-on-accent)" : "var(--nb-fg)" }}>{i * PAGE + 1}–{Math.min(chs, (i + 1) * PAGE)}</button>)}</div>}
</span><span data-testid="scope-time">{sec.toFixed(2)} s ／ {label || "ノードを選ぶと波形が出ます / select a node"}</span>
      </div>
      <div style={{ display: "flex", gap: "var(--nb-space-2)", marginTop: 4, ...(fill ? { flex: 1, minHeight: 48 } : {}) }}>
        <div data-testid="scope-legend" style={{ flex: "0 0 auto", width: 300, overflow: "auto", maxHeight: fill ? undefined : 100, fontSize: 11, display: "grid", gridTemplateColumns: "repeat(4, 1fr)", alignContent: "start", columnGap: "var(--nb-space-2)", rowGap: 1 }}>
          {series.map((x) => <div key={x.key} data-testid="legend-item" data-key={x.key} data-off={off.has(x.key) ? "1" : "0"} onMouseEnter={() => setHov(x.key)} onMouseLeave={() => setHov(null)}
            style={{ display: "flex", alignItems: "center", gap: 4, opacity: off.has(x.key) ? 0.4 : 1, fontWeight: hov === x.key ? 700 : 400 }}>
            <input type="color" data-testid={`legend-color-${x.key}`} value={/^#[0-9a-f]{6}$/i.test(x.color) ? x.color : channelPalette[0]} onChange={(e) => setColor(x.key, e.target.value)} title={tr("色を変える", "Change colour")} style={{ width: 14, height: 14, padding: 0, border: "none", background: "none", cursor: "pointer", flex: "0 0 auto" }} />
            <button data-testid={`legend-${x.key}`} aria-pressed={!off.has(x.key)} onClick={(e) => click(x.key, e)} title={tr("クリックで表示／非表示、Alt+クリックでこの 1 本だけ", "Click to show/hide, Alt+click to show only this one")}
              style={{ background: "none", border: "none", color: "var(--nb-fg)", font: "inherit", cursor: "pointer", padding: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", textAlign: "left", flex: 1, minWidth: 0 }}>{x.label}{hov === x.key && !off.has(x.key) ? ` ${cur(x)}` : ""}</button>
          </div>)}
        </div>
        <div style={{ position: "relative", flex: 1, minWidth: 0, display: "flex" }}>
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ width: "100%", ...(fill ? { flex: 1, minHeight: 48 } : { height: 100 }), display: "block", background: "var(--nb-bg)", borderRadius: 8 }}>
            {[0.25, 0.5, 0.75].map((f) => <line key={f} x1={0} x2={W} y1={H * f} y2={H * f} stroke="var(--nb-line)" strokeWidth={1} />)}
            {shown.map((x) => <g key={x.key}>
              <polyline data-testid="scope-trace" data-key={x.key} points={line(x)} fill="none" stroke={x.color} strokeWidth={hov === x.key ? 3.5 : 1.5} strokeOpacity={hov && hov !== x.key ? 0.45 : 1} vectorEffect="non-scaling-stroke" />
              <polyline points={line(x)} fill="none" stroke="transparent" strokeWidth={10} vectorEffect="non-scaling-stroke" pointerEvents="stroke" onMouseEnter={() => setHov(x.key)} onMouseLeave={() => setHov(null)} />
            </g>)}
            <line x1={W - 1} x2={W - 1} y1={0} y2={H} stroke="var(--nb-fg)" strokeWidth={2} />
          </svg>
          {hovS && !off.has(hovS.key) && <div data-testid="scope-readout" style={{ position: "absolute", left: 6, top: 4, fontSize: 11, padding: "var(--nb-border-w) var(--nb-space-2)", borderRadius: "var(--nb-radius-sm)", background: "var(--nb-panel)", border: `var(--nb-border-w) solid ${hovS.color}`, pointerEvents: "none" }}>{hovS.label} = {cur(hovS)}{hovS.norm ? tr("（0〜1 に正規化して表示）", " (drawn normalised)") : ""}</div>}
        </div>
      </div>
      {params.length > 0 && <div data-testid="scope-params" style={{ marginTop: 6, maxHeight: fill ? 110 : 160, overflow: "auto", fontSize: 12 }}>
        <div style={{ color: "var(--nb-muted)", fontSize: 11 }}>{tr("パラメータ（◆ = キー、色 = パラメータごと）", "Parameters (◆ = key, colour = per parameter)")}</div>
        {params.map((p, pi) => {
          const off = hidden.has(p.name); const ks = p.keys ?? []; const t0 = ks.length ? Math.min(0, ks[0][0]) : 0, t1 = ks.length ? Math.max(sec, ks[ks.length - 1][0], 1) : 1;
          const isBool = typeof p.value === "boolean", isNum = typeof p.value === "number";
          // colour by kind: ON = accent, OFF = muted, numbers = blue, text = warm; keyed (automated) rows get a diamond marker
          const kindColor = isBool ? (p.value ? "var(--nb-accent)" : "var(--nb-muted)") : PALETTE[pi % PALETTE.length];
          return <div key={p.name} data-testid="scope-param" data-kind={isBool ? "bool" : isNum ? "number" : "text"} style={{ display: "grid", gridTemplateColumns: `minmax(${layoutPx.colName}px,18%) minmax(${layoutPx.colValue}px,14%) 1fr`, gap: 8, alignItems: "center", padding: "var(--nb-space-1) 0 var(--nb-space-1) var(--nb-space-2)", borderLeft: `var(--nb-space-1) solid ${kindColor}` }}>
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", display: "flex", gap: 6, alignItems: "center", opacity: off ? 0.5 : 1 }} title={p.name}>
              <input type="checkbox" data-testid={`show-${p.name}`} checked={!off} aria-label={`${p.name} の表示 / show`} title="このパラメータの表示 ON / OFF / show or hide" onChange={() => setHidden((h) => { const n = new Set(h); if (n.has(p.name)) n.delete(p.name); else n.add(p.name); return n; })} />{p.name}{ks.length ? " ◆" : ""}</span>
            {off ? <span style={{ gridColumn: "2 / 4", color: "var(--nb-muted)", fontSize: 11 }}>非表示 / hidden</span> : isBool
              ? <button data-testid={`toggle-${p.name}`} aria-pressed={!!p.value} title="ON / OFF を切り替える / toggle" onClick={() => onSetParam?.(p.name, !p.value)} style={{ padding: "var(--nb-border-w) var(--nb-space-2)", borderRadius: 10, fontWeight: 700, fontSize: 11, cursor: "pointer", border: `var(--nb-border-w) solid ${kindColor}`, background: p.value ? "var(--nb-accent)" : "transparent", color: p.value ? "var(--nb-on-accent)" : "var(--nb-muted)" }}>{p.value ? "ON" : "OFF"}</button>
              : <span style={{ fontVariantNumeric: "tabular-nums", color: kindColor }}>{isNum ? Number((p.value as number).toFixed(3)) : String(p.value)}</span>}
            {!off && <svg viewBox="0 0 100 10" preserveAspectRatio="none" style={{ width: "100%", height: 14, background: "var(--nb-bg)", borderRadius: 4 }}>
              {ks.length > 0 && <line x1={Math.min(100, ((sec - t0) / (t1 - t0)) * 100)} x2={Math.min(100, ((sec - t0) / (t1 - t0)) * 100)} y1={0} y2={10} stroke="var(--nb-fg)" strokeWidth={0.8} />}
              {ks.map(([t], i) => <rect key={i} data-testid="scope-key" style={{ cursor: "ew-resize" }} x={((t - t0) / (t1 - t0)) * 100 - 1.6} y={3} width={3.2} height={4} transform={`rotate(45 ${((t - t0) / (t1 - t0)) * 100} 5)`} fill={kindColor}
                onPointerDown={(e) => { const el = e.currentTarget as SVGRectElement; const svg = el.ownerSVGElement!; el.setPointerCapture(e.pointerId);
                  const move = (ev: PointerEvent) => { const r = svg.getBoundingClientRect(); const f = Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)); onMoveKey?.(p.name, i, t0 + f * (t1 - t0)); };
                  const up = () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); }; el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); }}><title>キーを左右にドラッグして時間を変える / drag to change the time</title></rect>)}
            </svg>}
          </div>;
        })}
      </div>}
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "var(--nb-muted)" }}><span>-6.8 s</span><span>{lo.toFixed(2)} … {hi.toFixed(2)}{tr(`（${chs} ch、${pg * PAGE + 1}–${Math.min(chs, (pg + 1) * PAGE)} を表示）`, ` (${chs} ch, showing ${pg * PAGE + 1}–${Math.min(chs, (pg + 1) * PAGE)})`)}</span><span>now</span></div>
    </div>
  );
}

type ScopeProps = Parameters<typeof ScopeOne>[0];
/** Timeline. One selected node: its waveform and parameters. Several selected nodes: one row per node (name, waveform, parameters), stacked; each row folds. */
export function Scope(p: ScopeProps & { rows?: ScopeRow[]; selectedCount?: number }) {
  useLang();
  const [folded, setFolded] = useState<Set<string>>(new Set());
  const rows = p.rows ?? [];
  if (rows.length < 2) return <ScopeOne {...p} />;
  return (
    <div data-testid="scope-multi" style={{ padding: "var(--nb-space-2) var(--nb-space-3)", color: "var(--nb-fg)", ...(p.fill ? { height: "100%", boxSizing: "border-box", overflow: "auto" } : {}) }}>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 4 }}>
        <b>{tr("タイムライン", "Timeline")} ({rows.length})</b>
        <span style={{ color: "var(--nb-muted)" }}>{(p.selectedCount ?? rows.length) > rows.length ? tr(`先頭 ${rows.length} 個を表示（${p.selectedCount} 個選択中）`, `showing the first ${rows.length} of ${p.selectedCount} selected`) : ""}</span>
      </div>
      {rows.map((r) => {
        const f = folded.has(r.id);
        return (
          <div key={r.id} data-testid="scope-row" style={{ borderTop: "var(--nb-border-w) solid var(--nb-line)", contentVisibility: "auto", containIntrinsicSize: f ? `auto ${layoutPx.rowFold}px` : `auto ${layoutPx.rowOpen}px` }}>
            <button aria-expanded={!f} title={f ? tr("開く", "Expand") : tr("たたむ", "Collapse")} onClick={() => setFolded((s) => { const n = new Set(s); if (n.has(r.id)) n.delete(r.id); else n.add(r.id); return n; })}
              style={{ display: "flex", gap: 6, alignItems: "center", width: "100%", background: "none", border: "none", color: "var(--nb-fg)", font: "inherit", fontWeight: 700, padding: "var(--nb-space-1) 0", cursor: "pointer", textAlign: "left" }}>
              <span aria-hidden>{f ? "▸" : "▾"}</span>{r.label}
            </button>
            {!f && <ScopeOne values={r.values} label={r.label} info={p.info} params={r.params} extra={r.extra} onSetParam={r.onSetParam} onMoveKey={r.onMoveKey} />}
          </div>
        );
      })}
    </div>
  );
}
