// Linking a live source to targets, by eye: a figure of points (press one to pick what it drives) and a table with one row per target
// (which source, on / off, offset, gain, the value now, put it back). Neutral: points, names and numbers only; the app says what they mean.
// Nothing here changes size with its state: the figure keeps its box, the columns depend on the panel width only.
import { useEffect, useRef, type KeyboardEvent } from "react";
import { usePanZoom } from "./usePanZoom";
import { cameraMapper, cameraView } from "./cameraOverlay";
import { ChoiceButton, type ChoiceOption } from "./Controls";
import { ResetIcon } from "./icons";
import { NumberBox } from "./NumberBox";
import { bi, tr, useLang } from "./i18n";

export interface PointFigureProps {
  /** Places in the box, 0..1 (y down), or empty while there is nothing to show; null = this point is not seen now. */
  points: readonly (readonly [number, number] | null)[];
  links: readonly (readonly [number, number])[];
  /** Points that can be pressed: point number → name ("日本語 / English"). */
  names: Readonly<Record<number, string>>;
  /** The pressed point, and the points and links that belong to it. */
  selected?: number | null; lit?: readonly number[];
  /** Points drawn in the warning colour (e.g. not trusted now). */ warn?: readonly number[];
  /** Points switched off: drawn hollow, their links thin. */ off?: readonly number[];
  /** Width ÷ height of the place the points are in (default 1). With a picture: the picture's, as shown (`cameraAspect`), and the points as `cameraShown` gives them. */ aspect?: number;
  /** A live picture behind the points (a video, a bitmap or a canvas; asked about 30 times a second; null = none now). It follows the camera view's mirror and turn. */ picture?(): unknown;
  onPick(point: number): void;
  /** Shown in the middle while `points` is empty. */ empty?: string;
  /** Height in control heights (default 9). */ rows?: number; /** and never higher than this (a CSS length, e.g. "34vh"), so that what stands under it stays in view in a low window */ maxHeight?: string; testId?: string; label: string;
}
/** The live picture, fitted in the box. The box does not change when the picture comes or goes. */
function Picture({ video, testId }: { video(): unknown; testId: string }) {
  const cv = useRef<HTMLCanvasElement>(null), get = useRef(video); get.current = video;
  useEffect(() => { const t = setInterval(() => { const c = cv.current, g = c?.getContext("2d"); if (!c || !g) return; const v = get.current() as (HTMLVideoElement & ImageBitmap) | null, vw = v?.videoWidth ?? v?.width ?? 0, vh = v?.videoHeight ?? v?.height ?? 0, k = window.devicePixelRatio || 1, w = Math.min(1600, Math.max(1, Math.round(c.clientWidth * k))), h = Math.min(1200, Math.max(1, Math.round(c.clientHeight * k)));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } else g.clearRect(0, 0, w, h); const on = vw > 0; c.dataset.on = on ? "1" : "0"; if (!on || !v) return;
    const m = cameraMapper(w, h, vw, vh, cameraView()); g.save(); m.apply(g); g.drawImage(v, -vw / 2, -vh / 2, vw, vh); g.restore(); }, 33); return () => clearInterval(t); }, []);
  return <canvas ref={cv} aria-hidden="true" data-testid={testId} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }} />;
}
/** A figure of points and links in a box of fixed height, over a live picture when there is one. Pressable points take the pointer, Tab and Enter. */
export function PointFigure({ points, links, names, selected = null, lit = [], warn = [], off = [], aspect = 1, picture, onPick, empty, rows = 9, maxHeight, testId = "point-figure", label }: PointFigureProps) {
  useLang(); const { host, layer } = usePanZoom(); const S = 100, W = S * aspect, at = (i: number) => [points[i]![0] * W, points[i]![1] * S] as const, on = (i: number) => lit.includes(i) && !off.includes(i), seen = !!picture?.();
  const drawn = links.filter(([a, b]) => points[a] && points[b]);
  // dots and lines shrink with a small figure (a hand far from the camera), so its points stay apart
  const lens = drawn.map(([a, b]) => Math.hypot(at(a)[0] - at(b)[0], at(a)[1] - at(b)[1])).sort((x, y) => x - y), size = lens.length ? Math.min(1, Math.max(0.4, lens[lens.length >> 1] / 7)) : 1;
  return <div ref={host} data-testid={testId} role="group" aria-label={bi(label)} style={{ position: "relative", height: maxHeight ? `min(calc(var(--nb-ctl-h) * ${rows}), ${maxHeight})` : `calc(var(--nb-ctl-h) * ${rows})`, background: "var(--nb-bg)", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: "var(--nb-radius-sm)", overflow: "hidden" }}>
    <div ref={layer} style={{ position: "absolute", inset: 0 }}>{picture && <Picture video={picture} testId={`${testId}-picture`} />}
    {points.length > 0 && <svg viewBox={`0 0 ${W} ${S}`} preserveAspectRatio="xMidYMid meet" style={{ position: "relative", display: "block", width: "100%", height: "100%" }}>
      {seen && drawn.map(([a, b]) => <line key={`h${a}-${b}`} x1={at(a)[0]} y1={at(a)[1]} x2={at(b)[0]} y2={at(b)[1]} strokeLinecap="round" strokeWidth={2.6 * size} style={{ stroke: "var(--nb-bg)", opacity: 0.6 }} />)}
      {drawn.map(([a, b]) => { const no = off.includes(a) || off.includes(b); return <line key={`${a}-${b}`} x1={at(a)[0]} y1={at(a)[1]} x2={at(b)[0]} y2={at(b)[1]} strokeLinecap="round" strokeWidth={(on(a) && on(b) ? 2 : no ? 0.5 : 1) * size} style={{ stroke: on(a) && on(b) ? "var(--nb-accent)" : seen && !no ? "var(--nb-fg)" : "var(--nb-line)" }} />; })}
      {points.map((q, i) => { if (!q) return null; const [x, y] = at(i), name = names[i], no = off.includes(i), fill = no ? "var(--nb-bg)" : warn.includes(i) ? "var(--nb-warn)" : i === selected ? "var(--nb-accent)" : name ? "var(--nb-fg)" : "var(--nb-muted)";
        if (!name) return <circle key={i} cx={x} cy={y} r={size} style={{ fill }} />;
        const pick = () => onPick(i);
        return <g key={i} role="button" tabIndex={0} aria-pressed={i === selected} aria-label={bi(name)} data-testid={`${testId}-${i}`} onClick={pick} onKeyDown={(e: KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } }} style={{ cursor: "pointer" }}>
          <title>{bi(name)}</title><circle cx={x} cy={y} r={4.5 * size} style={{ fill: "transparent" }} /><circle cx={x} cy={y} r={(i === selected ? 2.6 : 1.9) * size} strokeWidth={no ? 0.6 : 0} style={{ fill, stroke: "var(--nb-muted)" }} /></g>; })}
    </svg>}</div>
    {points.length === 0 && <div data-testid={`${testId}-empty`} style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", textAlign: "center", padding: "var(--nb-space-3)", color: "var(--nb-muted)" }}>{bi(empty ?? "")}</div>}
  </div>;
}

export interface MapRow {
  id: string; /** "日本語 / English" */ name: string; title?: string;
  /** Id of the source ("" = none) and what it is by default. */ source: string; defaultSource: string;
  on: boolean; offset: number; /** 1 = as it is */ gain: number;
  /** The value the target gets now; null = none. */ value: number | null;
  /** Drawn in the warning colour, with the reason as tooltip (e.g. an approximation). */ warn?: string;
}
export interface MapTableProps { rows: MapRow[]; sources: ChoiceOption<string>[]; /** The lit row. */ selected?: string | null; onSelect?(id: string): void; onChange(id: string, patch: Partial<Pick<MapRow, "source" | "on" | "offset" | "gain">>): void; onReset(id: string): void; unit?: string; /** ± limit of the offset (default 90) */ maxOffset?: number; testId?: string }
export const mapRowEdited = (r: Pick<MapRow, "source" | "defaultSource" | "on" | "offset" | "gain">): boolean => r.source !== r.defaultSource || !r.on || r.offset !== 0 || Math.abs(r.gain - 1) > 1e-9;
/** One row per target. The gain is shown in percent (100 = as it is). A changed row shows the put-it-back arrow in a place kept for it. */
export function MapTable({ rows, sources, selected, onSelect, onChange, onReset, unit = "", maxOffset = 90, testId = "map-table" }: MapTableProps) {
  useLang(); const h = "var(--nb-ctl-h)", head = { color: "var(--nb-muted)", fontSize: "var(--nb-font-small)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } as const;
  const grid = { display: "grid", gridTemplateColumns: `${h} minmax(0, 1.1fr) minmax(0, 1.5fr) minmax(0, 1fr) minmax(0, 1fr) calc(${h} * 1.6) ${h}`, columnGap: "var(--nb-space-1)", alignItems: "center", minHeight: h } as const;
  return <div data-testid={testId}>
    <div style={grid}><span /><span style={head}>{tr("関節", "Target")}</span><span style={head}>{tr("使う点", "Source")}</span><span style={head}>{tr("ずれ", "Offset")}{unit}</span><span style={head}>{tr("倍率", "Gain")}%</span><span style={{ ...head, textAlign: "right" }}>{tr("今", "Now")}</span><span /></div>
    {rows.map((r) => { const edited = mapRowEdited(r), sel = r.id === selected;
      return <div key={r.id} data-testid={`${testId}-${r.id}`} data-selected={sel} onPointerDown={() => onSelect?.(r.id)} style={{ ...grid, marginTop: "var(--nb-space-1)", borderRadius: "var(--nb-radius-sm)", background: sel ? "color-mix(in srgb, var(--nb-accent) 18%, transparent)" : "transparent" }}>
        <input type="checkbox" data-testid={`${testId}-${r.id}-on`} checked={r.on} aria-label={tr("使う", "Use")} title={tr("使う（外すと、この関節は今の形のまま）", "Use (off: this target stays as it is)")} onChange={(e) => onChange(r.id, { on: e.target.checked })} style={{ justifySelf: "center", margin: 0, accentColor: "var(--nb-accent)" }} />
        <span title={`${bi(r.name)}${r.warn ? ` — ${bi(r.warn)}` : r.title ? ` — ${bi(r.title)}` : ""}`} style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: r.warn ? "var(--nb-warn)" : "var(--nb-fg)" }}>{bi(r.name)}</span>
        <span style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", minWidth: 0 }}><ChoiceButton value={r.source} options={sources} onChange={(v) => onChange(r.id, { source: v })} width="100%" testId={`${testId}-${r.id}-source`} disabled={!r.on} /></span>
        <span data-testid={`${testId}-${r.id}-offset`} style={{ minWidth: 0 }}><NumberBox value={r.offset} min={-maxOffset} max={maxOffset} onCommit={(v) => onChange(r.id, { offset: v })} defaultValue={0} resetButton={false} name={tr("ずれ", "Offset")} /></span>
        <span data-testid={`${testId}-${r.id}-gain`} style={{ minWidth: 0 }}><NumberBox value={Math.round(r.gain * 100)} min={-200} max={200} onCommit={(v) => onChange(r.id, { gain: v / 100 })} defaultValue={100} resetButton={false} name={tr("倍率", "Gain")} /></span>
        <span data-testid={`${testId}-${r.id}-value`} style={{ textAlign: "right", fontFamily: "var(--nb-mono)", fontSize: "var(--nb-font-small)", fontVariantNumeric: "tabular-nums", color: "var(--nb-muted)", overflow: "hidden", whiteSpace: "nowrap" }}>{r.value === null || !r.on ? "–" : `${r.value.toFixed(0)}${unit}`}</span>
        <button type="button" data-testid={`${testId}-${r.id}-reset`} disabled={!edited} aria-label={tr("この行を既定に戻す", "Put this row back")} title={tr("この行を既定に戻す", "Put this row back")} onClick={() => onReset(r.id)} style={{ width: h, height: h, padding: 0, border: "none", background: "transparent", color: "var(--nb-accent)", cursor: edited ? "pointer" : "default", visibility: edited ? "visible" : "hidden", display: "grid", placeItems: "center" }}><ResetIcon /></button>
      </div>; })}
  </div>;
}
