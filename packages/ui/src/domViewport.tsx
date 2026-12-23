// The header corner of a hand-drawn 3D viewport, as in Blender: an "Overlays" menu (show / hide the view's layers) and the navigation gizmo.
import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { ActionButton, ToggleButton } from "./Controls";
import { useLang } from "./i18n";
import { overlayDefaultsDiff, type OverlayDefaults } from "./overlayDefaults";
import { AXIS_VIEWS, viewCamera, type AxisView, type Viewport3DControl } from "../../ui-model/src/viewport3d";

/** One row of the Overlays menu: an on/off toggle, or, with `value`, a 0–100 slider (e.g. a layer's opacity, as Blender's overlay popover). */
export interface OverlayItem { id: string; en: string; ja: string; on: boolean; /** Makes the row a slider from 0 to 100 (`onValue` gets the value). */ value?: number }
export interface DomOverlayMenuOptions { items: OverlayItem[]; testId?: string; onChange(id: string, on: boolean): void; /** For slider rows. */ onValue?(id: string, value: number): void;
  /** The values a "Defaults" button at the bottom of the menu puts back (toggles in `on`, sliders in `values`). The button is always there
   *  when this is given and is only enabled while something differs, so the menu keeps its size. Each row that changes gets `onChange` / `onValue`. */
  defaults?: OverlayDefaults }

function OverlayMenu({ o }: { o: DomOverlayMenuOptions }) {
  const lang = useLang(), [open, setOpen] = useState(false), [on, setOn] = useState(() => Object.fromEntries(o.items.map((i) => [i.id, i.on]))), box = useRef<HTMLDivElement>(null);
  const [val, setVal] = useState(() => Object.fromEntries(o.items.filter((i) => i.value !== undefined).map((i) => [i.id, i.value as number])));
  useEffect(() => {
    if (!open) return;
    const out = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); }, esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("pointerdown", out, true); window.addEventListener("keydown", esc, true);
    return () => { window.removeEventListener("pointerdown", out, true); window.removeEventListener("keydown", esc, true); };
  }, [open]);
  const tid = o.testId ?? "overlays";
  return <div ref={box} style={{ position: "relative" }}>
    <ActionButton testId={tid} onClick={() => setOpen(!open)}>{lang === "ja" ? "オーバーレイ ▾" : "Overlays ▾"}</ActionButton>
    {open && <div data-testid={`${tid}-menu`} style={{ position: "absolute", right: 0, top: "100%", marginTop: "var(--nb-space-1)", display: "flex", flexDirection: "column", gap: "var(--nb-space-1)", padding: "var(--nb-space-2)", background: "var(--nb-panel)", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: "var(--nb-radius)", boxShadow: "var(--nb-shadow)", whiteSpace: "nowrap", alignItems: "stretch" }}>
      {o.items.map((i) => i.value !== undefined
        ? <label key={i.id} style={{ display: "grid", gridTemplateColumns: "1fr 3.2em", alignItems: "center", gap: "var(--nb-space-1)", padding: "0 var(--nb-space-2)", font: "inherit", fontSize: "var(--nb-font-small)", color: "var(--nb-fg)" }}>
            <span>{lang === "ja" ? i.ja : i.en}</span><span style={{ textAlign: "right", fontVariantNumeric: "tabular-nums", color: "var(--nb-muted)" }}>{Math.round(val[i.id])}%</span>
            <input type="range" min={0} max={100} step={1} value={val[i.id]} data-testid={`${tid}-${i.id}`} style={{ gridColumn: "1 / span 2", width: "100%", accentColor: "var(--nb-accent)" }}
              onChange={(e) => { const v = Number(e.currentTarget.value); setVal({ ...val, [i.id]: v }); o.onValue?.(i.id, v); }} />
          </label>
        : <ToggleButton key={i.id} testId={`${tid}-${i.id}`} on={on[i.id]} onToggle={() => { const v = !on[i.id]; setOn({ ...on, [i.id]: v }); o.onChange(i.id, v); }}>{lang === "ja" ? i.ja : i.en}</ToggleButton>)}
      {o.defaults && (() => { const diff = overlayDefaultsDiff(on, val, o.defaults!);
        return <ActionButton testId={`${tid}-defaults`} disabled={!diff.any} title={lang === "ja" ? "この一覧を初期の状態に戻す" : "Put this list back to its defaults"} onClick={() => {
          for (const [k, v] of Object.entries(diff.on)) o.onChange(k, v);
          for (const [k, v] of Object.entries(diff.values)) o.onValue?.(k, v);
          setOn({ ...on, ...diff.on }); setVal({ ...val, ...diff.values }); }}>{lang === "ja" ? "↺ 初期値に戻す" : "↺ Defaults"}</ActionButton>; })()}
    </div>}
  </div>;
}

export function domOverlayMenu(o: DomOverlayMenuOptions): { el: HTMLDivElement; dispose(): void } {
  const el = document.createElement("div"); const root = createRoot(el); root.render(<OverlayMenu o={o} />);
  return { el, dispose() { queueMicrotask(() => root.unmount()); } };
}

const ENDS: { view: AxisView; v: [number, number, number]; label: string; tone: string }[] = [
  { view: "right", v: [1, 0, 0], label: "X", tone: "var(--nb-warn)" }, { view: "left", v: [-1, 0, 0], label: "", tone: "var(--nb-warn)" },
  { view: "top", v: [0, 1, 0], label: "Y", tone: "var(--nb-accent)" }, { view: "bottom", v: [0, -1, 0], label: "", tone: "var(--nb-accent)" },
  { view: "front", v: [0, 0, 1], label: "Z", tone: "var(--nb-muted)" }, { view: "back", v: [0, 0, -1], label: "", tone: "var(--nb-muted)" },
];
function Gizmo({ ctl }: { ctl: Viewport3DControl }) {
  const lang = useLang(), drag = useRef<{ x: number; y: number; moved: boolean; view?: AxisView } | null>(null);
  const c = viewCamera(ctl.state(), ctl.fovDeg), dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const ends = ENDS.map((e) => ({ ...e, x: dot(e.v, c.right) * 36, y: -dot(e.v, c.up) * 36, z: dot(e.v, c.back) })).sort((a, b) => a.z - b.z);
  return <svg viewBox="-50 -50 100 100" data-testid="view-gizmo" style={{ width: "5.5em", height: "5.5em", cursor: "pointer", touchAction: "none", userSelect: "none" }}
    onPointerDown={(e) => { e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, moved: false, view: (e.target as Element).closest("[data-view]")?.getAttribute("data-view") as AxisView | undefined }; }}
    onPointerMove={(e) => { const d = drag.current; if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; if (!d.moved && Math.hypot(dx, dy) < 3) return; d.moved = true; d.x = e.clientX; d.y = e.clientY; ctl.orbit(dx, dy); }}
    onPointerUp={() => { const d = drag.current; drag.current = null; if (d && !d.moved && d.view) ctl.axis(d.view); }}>
    <circle r="48" style={{ fill: "var(--nb-fg)", opacity: 0.07 }} />
    {ends.map((e) => <g key={e.view} data-view={e.view} style={{ opacity: e.z < -0.01 ? 0.55 : 1 }}>
      <title>{lang === "ja" ? AXIS_VIEWS[e.view].ja : AXIS_VIEWS[e.view].en}</title>
      {e.label && <line x1="0" y1="0" x2={e.x} y2={e.y} style={{ stroke: e.tone, strokeWidth: 3 }} />}
      <circle cx={e.x} cy={e.y} r="11" style={{ fill: e.label ? e.tone : "var(--nb-panel)", stroke: e.tone, strokeWidth: 2 }} />
      {e.label && <text x={e.x} y={e.y} textAnchor="middle" dominantBaseline="central" style={{ fill: "var(--nb-panel)", fontSize: 13, fontWeight: 700 }}>{e.label}</text>}
    </g>)}
  </svg>;
}

/** `update()` after every camera change redraws the axes. */
export function domViewGizmo(ctl: Viewport3DControl): { el: HTMLDivElement; update(): void; dispose(): void } {
  const el = document.createElement("div"); el.style.lineHeight = "0"; const root = createRoot(el); const draw = () => root.render(<Gizmo ctl={ctl} />); draw();
  return { el, update: draw, dispose() { queueMicrotask(() => root.unmount()); } };
}
