// The header corner of a hand-drawn 3D viewport, as in Blender: an "Overlays" menu (show / hide the view's layers) and the navigation gizmo.
import { useMenuAim } from "./menuAim";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { ActionButton, ToggleButton } from "./Controls";
import { useLang } from "./i18n";
import { ResetIcon } from "./icons";
import { overlayRadio, overlayDefaultsDiff, overlayColor, overlayMenuRoom, overlaySubTop, type OverlayDefaults } from "./overlayDefaults";
import { AXIS_VIEWS, viewCamera, type AxisView, type Viewport3DControl } from "../../ui-model/src/viewport3d";

/** One row of the Overlays menu: an on/off toggle, or, with `value`, a 0–100 slider (e.g. a layer's opacity, as Blender's overlay popover). */
/** A fixed choice of a colour row. `color` null = the layer's own default look (e.g. colours that carry a meaning). */
export interface OverlaySwatch { color: string | null; en: string; ja: string }
export interface OverlayItem { id: string; en: string; ja: string; on: boolean; /** The id of the group (see `groups`) this row is listed under; none = above the groups, always shown. */ group?: string; /** Makes the row a slider from 0 to 100 (`onValue` gets the value). */ value?: number;
  /** Makes the row a colour choice (`onColor` gets "#rrggbb" or null): the fixed swatches in a row, then the system colour picker for any other colour.
   *  The row keeps its size whatever is chosen. */
  color?: { value: string | null; swatches: OverlaySwatch[] };
  /** Makes the row a command (`onAction` gets its id): a one-line row that is pressed, not switched, such as "Load a file…". The menu
   *  stays open. `on` is not used. */
  action?: boolean;
  /** One of several: of the rows with the same name here exactly one is on. Pressing a row that is off turns it on and the others off;
   *  `onChange` gets the pressed one only. Pressing the one that is on does nothing. */
  radio?: string }
export interface DomOverlayMenuOptions { items: OverlayItem[]; testId?: string; onChange(id: string, on: boolean): void; /** For slider rows. */ onValue?(id: string, value: number): void; /** For colour rows. */ onColor?(id: string, color: string | null): void; /** For command rows. */ onAction?(id: string): void;
  /** The values a "Defaults" button at the bottom of the menu puts back (toggles in `on`, sliders in `values`). The button is always there
   *  when this is given and is only enabled while something differs, so the menu keeps its size. Each row that changes gets `onChange` / `onValue`. */
  defaults?: OverlayDefaults;
  /** The side of the view the button stands on (default "right"). "left": the list is level with the button's left edge and the sub-menus open to the right. */
  align?: "left" | "right";
  /** The name on the button that opens the list (default "Overlays"). */
  label?: { en: string; ja: string };
  /** Sub-menus, as in Blender: each is one row of the list ending in ▸; resting the pointer on it (or pressing it) opens its rows in a
   *  second list beside the menu, level with that row. One is open at a time. Rows name their group with `group`. */
  groups?: { id: string; en: string; ja: string;
    /** Adds a "Defaults" row at the bottom of this sub-menu that puts back only its own rows (the values of `defaults`). Always there,
     *  enabled only while one of its rows differs, so the sub-menu keeps its size. */
    defaults?: boolean }[] }

/** Start colour of a colour picker whose row has no colour yet (mid grey; written without a hex literal for the token check). */
const GREY = "#" + "80".repeat(3);
function OverlayMenu({ o }: { o: DomOverlayMenuOptions }) {
  const lang = useLang(), [open, setOpen] = useState(false), [on, setOn] = useState(() => Object.fromEntries(o.items.map((i) => [i.id, i.on]))), box = useRef<HTMLDivElement>(null);
  const [val, setVal] = useState(() => Object.fromEntries(o.items.filter((i) => i.value !== undefined).map((i) => [i.id, i.value as number])));
  const [col, setCol] = useState<Record<string, string | null>>(() => Object.fromEntries(o.items.filter((i) => i.color).map((i) => [i.id, overlayColor(i.color!.value)])));
  useEffect(() => {
    if (!open) return;
    const out = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); }, esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("pointerdown", out, true); window.addEventListener("keydown", esc, true);
    return () => { window.removeEventListener("pointerdown", out, true); window.removeEventListener("keydown", esc, true); };
  }, [open]);
  // The list never runs out of what can be seen: it is as tall as the room between its top and the bottom of the first ancestor that
  // clips (or the window), and scrolls inside when it has more rows than that.
  const menu = useRef<HTMLDivElement>(null), [room, setRoom] = useState<number | null>(null);
  useLayoutEffect(() => {
    if (!open) { setRoom(null); return; }
    const fit = () => { const m = menu.current; if (!m) return; let bottom = window.innerHeight;
      for (let a = m.parentElement; a; a = a.parentElement) { const f = getComputedStyle(a).overflowY; if (f !== "visible") bottom = Math.min(bottom, a.getBoundingClientRect().bottom); }
      setRoom(overlayMenuRoom(m.getBoundingClientRect().top, bottom, parseFloat(getComputedStyle(m).paddingTop) || 0)); };
    fit(); window.addEventListener("resize", fit); return () => window.removeEventListener("resize", fit);
  }, [open]);
  const tid = o.testId ?? "overlays";
  // The open sub-menu and where it is drawn: beside the menu (toward the inside of the view), its top level with its row, never lower
  // than the room under it allows.
  const groups = o.groups ?? [], [sub, setSub] = useState<{ id: string; top: number; beside: number; room: number } | null>(null), side = o.align ?? "right";
  const showSub = (id: string, rowEl: HTMLElement) => { const b = box.current, m = menu.current; if (!b || !m) return; if (sub?.id === id) return;
    const br = b.getBoundingClientRect(), mr = m.getBoundingClientRect(), rr = rowEl.getBoundingClientRect(), pad = parseFloat(getComputedStyle(m).paddingTop) || 0;
    let bottom = window.innerHeight; for (let a = m.parentElement; a; a = a.parentElement) { if (getComputedStyle(a).overflowY !== "visible") bottom = Math.min(bottom, a.getBoundingClientRect().bottom); }
    const n = o.items.filter((i) => i.group === id).length + (o.groups?.find((g) => g.id === id)?.defaults && o.defaults ? 1 : 0), want = n * rr.height * 2.2 + pad * 2, top = overlaySubTop(rr.top - pad, want, mr.top, bottom - pad);
    setSub({ id, top: top - br.top, beside: (side === "left" ? mr.right - br.left : br.right - mr.left) + pad / 2, room: overlayMenuRoom(top, bottom, pad) }); };
  useEffect(() => { if (!open) setSub(null); }, [open]);
  const aim = useMenuAim(), subBox = useRef<HTMLDivElement>(null), [shift, setShift] = useState(0);   // a slanted move to the open sub-menu does not switch it (menuAim.ts)
  const row = (i: OverlayItem) => i.action
        ? <button key={i.id} type="button" role="menuitem" data-testid={`${tid}-${i.id}`} onClick={() => o.onAction?.(i.id)}
            style={{ display: "block", width: "100%", minHeight: "var(--nb-ctl-h)", boxSizing: "border-box", padding: "0 var(--nb-space-2)", textAlign: "left", whiteSpace: "nowrap", border: "none", borderRadius: "var(--nb-radius)", background: "transparent", color: "var(--nb-fg)", font: "inherit", fontSize: "var(--nb-font-small)", cursor: "pointer" }}>{lang === "ja" ? i.ja : i.en}</button>
        : i.color
        ? <div key={i.id} data-testid={`${tid}-${i.id}`} role="radiogroup" aria-label={lang === "ja" ? i.ja : i.en} style={{ display: "grid", gap: "var(--nb-space-1)", padding: "0 var(--nb-space-2)", fontSize: "var(--nb-font-small)", color: "var(--nb-fg)" }}>
            <span>{lang === "ja" ? i.ja : i.en}</span>
            <div style={{ display: "flex", alignItems: "center", gap: "var(--nb-space-1)" }}>
              {i.color.swatches.map((w, n) => { const c = overlayColor(w.color), picked = col[i.id] === c; const pick = () => { setCol({ ...col, [i.id]: c }); o.onColor?.(i.id, c); };
                return <button key={n} type="button" role="radio" aria-checked={picked} data-testid={`${tid}-${i.id}-${n}`} title={lang === "ja" ? w.ja : w.en} aria-label={lang === "ja" ? w.ja : w.en} onClick={pick}
                  style={{ width: "var(--nb-ctl-h)", height: "var(--nb-ctl-h)", boxSizing: "border-box", padding: 0, flex: "0 0 auto", borderRadius: "var(--nb-radius)", cursor: "pointer", outline: picked ? "calc(var(--nb-border-w) * 2) solid var(--nb-accent)" : "none", outlineOffset: "var(--nb-border-w)",
                    border: "none", background: "transparent", color: "var(--nb-fg)", font: "inherit", fontSize: "var(--nb-font-small)" }}>
                  {/* the fill is on a child: the app-wide rule that keeps buttons frameless at rest would take a fill off the button itself */}
                  <span aria-hidden style={{ display: "grid", placeItems: "center", width: "100%", height: "100%", boxSizing: "border-box", borderRadius: "var(--nb-radius)", border: "var(--nb-border-w) solid var(--nb-line)", background: c ?? "transparent" }}>{c ? "" : <ResetIcon />}</span></button>; })}
              {(() => { const fixed = i.color!.swatches.some((w) => overlayColor(w.color) === col[i.id]), own = !fixed && col[i.id] !== null;
                return <input type="color" data-testid={`${tid}-${i.id}-pick`} title={lang === "ja" ? "ほかの色を選ぶ" : "Pick another colour"} aria-label={lang === "ja" ? "ほかの色を選ぶ" : "Pick another colour"} value={col[i.id] ?? i.color!.swatches.map((w) => overlayColor(w.color)).find((x) => x) ?? GREY}
                  style={{ width: "calc(var(--nb-ctl-h) * 1.6)", height: "var(--nb-ctl-h)", boxSizing: "border-box", padding: 0, flex: "0 0 auto", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: "var(--nb-radius)", background: "transparent", cursor: "pointer", outline: own ? "calc(var(--nb-border-w) * 2) solid var(--nb-accent)" : "none", outlineOffset: "var(--nb-border-w)" }}
                  onChange={(e) => { const c = overlayColor(e.currentTarget.value); if (!c) return; setCol({ ...col, [i.id]: c }); o.onColor?.(i.id, c); }} />; })()}
            </div>
          </div>
        : i.value !== undefined
        ? <label key={i.id} style={{ display: "grid", gridTemplateColumns: "1fr 3.2em", alignItems: "center", gap: "var(--nb-space-1)", padding: "0 var(--nb-space-2)", font: "inherit", fontSize: "var(--nb-font-small)", color: "var(--nb-fg)" }}>
            <span>{lang === "ja" ? i.ja : i.en}</span><span style={{ textAlign: "right", fontVariantNumeric: "tabular-nums", color: "var(--nb-muted)" }}>{Math.round(val[i.id])}%</span>
            <input type="range" min={0} max={100} step={1} value={val[i.id]} data-testid={`${tid}-${i.id}`} style={{ gridColumn: "1 / span 2", width: "100%", accentColor: "var(--nb-accent)" }}
              onChange={(e) => { const v = Number(e.currentTarget.value); setVal({ ...val, [i.id]: v }); o.onValue?.(i.id, v); }} />
          </label>
        : i.radio
        ? <ToggleButton key={i.id} testId={`${tid}-${i.id}`} on={on[i.id]} onToggle={() => { if (on[i.id]) return; setOn(overlayRadio(o.items, on, i.id)); o.onChange(i.id, true); }}>{lang === "ja" ? i.ja : i.en}</ToggleButton>
        : <ToggleButton key={i.id} testId={`${tid}-${i.id}`} on={on[i.id]} onToggle={() => { const v = !on[i.id]; setOn({ ...on, [i.id]: v }); o.onChange(i.id, v); }}>{lang === "ja" ? i.ja : i.en}</ToggleButton>;
  // The "Defaults" row: of the whole menu (group null) or of one sub-menu, which puts back only that group's rows.
  // A sub-menu that would run out of a narrow view is moved back over the menu just enough to be seen whole.
  useLayoutEffect(() => { const el = subBox.current; if (!sub || !el) return; const r = el.getBoundingClientRect(); let lo = 0, hi = window.innerWidth;
    for (let a = el.parentElement; a; a = a.parentElement) { if (getComputedStyle(a).overflowX !== "visible") { const c = a.getBoundingClientRect(); lo = Math.max(lo, c.left); hi = Math.min(hi, c.right); } }
    setShift(Math.max(0, side === "left" ? r.right + shift - hi : lo - (r.left - shift))); }, [sub?.id, lang]);
  const defaultsRow = (group: string | null) => { const ids = group === null ? null : new Set(o.items.filter((i) => i.group === group).map((i) => i.id)), only = <T,>(r: Record<string, T>): Record<string, T> => (ids ? Object.fromEntries(Object.entries(r).filter(([k]) => ids.has(k))) : r);
    const all = overlayDefaultsDiff(on, val, o.defaults!, col), diff = { on: only(all.on), values: only(all.values), colors: only(all.colors) }, any = Object.keys(diff.on).length + Object.keys(diff.values).length + Object.keys(diff.colors).length > 0;
    return <ActionButton testId={group === null ? `${tid}-defaults` : `${tid}-defaults-${group}`} disabled={!any} title={lang === "ja" ? "この一覧を初期の状態に戻す" : "Put this list back to its defaults"} onClick={() => {
      for (const [k, v] of Object.entries(diff.on)) o.onChange(k, v);
      for (const [k, v] of Object.entries(diff.values)) o.onValue?.(k, v);
      for (const [k, v] of Object.entries(diff.colors)) o.onColor?.(k, overlayColor(v));
      setOn({ ...on, ...diff.on }); setVal({ ...val, ...diff.values }); setCol({ ...col, ...Object.fromEntries(Object.entries(diff.colors).map(([k, v]) => [k, overlayColor(v)])) }); }}><span style={{ display: "inline-flex", alignItems: "center", gap: "var(--nb-space-1)" }}><ResetIcon />{lang === "ja" ? "初期値に戻す" : "Defaults"}</span></ActionButton>; };
  return <div ref={box} style={{ position: "relative" }}>
    <ActionButton testId={tid} onClick={() => setOpen(!open)}>{lang === "ja" ? (o.label?.ja ?? "オーバーレイ") : (o.label?.en ?? "Overlays")} ▾</ActionButton>
    {open && <div ref={menu} {...aim.menu} data-testid={`${tid}-menu`} style={{ position: "absolute", [side]: 0, top: "100%", marginTop: "var(--nb-space-1)", display: "flex", flexDirection: "column", gap: "calc(var(--nb-space-1) / 2)", padding: "var(--nb-space-2)",
      // compact rows (a long list of switches): the text a little smaller than the body text, the rows a little lower
      fontSize: "calc(var(--nb-font-small) * 1.08)", ...({ "--nb-ctl-h": "calc(var(--nb-font-small) * 2)" } as React.CSSProperties),
      zIndex: 5, boxSizing: "border-box", overflowY: "auto", overscrollBehavior: "contain", ...(room !== null ? { maxHeight: room } : {}), background: "var(--nb-panel)", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: "var(--nb-radius)", boxShadow: "var(--nb-shadow)", whiteSpace: "nowrap", alignItems: "stretch" }}>
      {o.items.filter((i) => !i.group || !groups.some((g) => g.id === i.group)).map(row)}
      {/* Sub-menus as in Blender: a row with ▸ at its end; resting the pointer on it (or pressing it) opens its rows in a list beside the menu. */}
      {groups.map((g) => <button key={g.id} type="button" data-testid={`${tid}-group-${g.id}`} aria-haspopup="menu" aria-expanded={sub?.id === g.id}
        onPointerEnter={(e) => { const el = e.currentTarget; aim.enter(e, () => subBox.current, () => showSub(g.id, el)); }} onPointerLeave={aim.cancel}
        onFocus={(e) => { aim.cancel(); showSub(g.id, e.currentTarget); }} onClick={(e) => { aim.cancel(); showSub(g.id, e.currentTarget); }}
        style={{ display: "grid", gridTemplateColumns: "minmax(max-content,1fr) 1em", alignItems: "center", gap: "var(--nb-space-2)", height: "var(--nb-ctl-h)", minHeight: "var(--nb-ctl-h)", padding: "0 var(--nb-space-2)", border: "none", borderRadius: "var(--nb-radius)", background: sub?.id === g.id ? "var(--nb-hover, var(--nb-line))" : "transparent", color: "var(--nb-fg)", font: "inherit", textAlign: "left", cursor: "default" }}>
        <span>{lang === "ja" ? g.ja : g.en}</span><span aria-hidden style={{ color: "var(--nb-muted)", textAlign: "right" }}>▸</span></button>)}
      {o.defaults && defaultsRow(null)}
    </div>}
    {open && sub && <div ref={subBox} data-testid={`${tid}-sub`} role="menu" style={{ position: "absolute", [side]: sub.beside - shift, top: sub.top, display: "flex", flexDirection: "column", gap: "calc(var(--nb-space-1) / 2)", padding: "var(--nb-space-2)",
      fontSize: "calc(var(--nb-font-small) * 1.08)", ...({ "--nb-ctl-h": "calc(var(--nb-font-small) * 2)" } as React.CSSProperties),
      zIndex: 6, boxSizing: "border-box", overflowY: "auto", overscrollBehavior: "contain", maxHeight: sub.room, background: "var(--nb-panel)", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: "var(--nb-radius)", boxShadow: "var(--nb-shadow)", whiteSpace: "nowrap", alignItems: "stretch" }}>
      {o.items.filter((i) => i.group === sub.id).map(row)}
      {o.defaults && o.groups?.find((g) => g.id === sub.id)?.defaults && defaultsRow(sub.id)}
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
    onPointerUp={() => { const d = drag.current; drag.current = null; if (d && !d.moved && d.view) ctl.clickAxis(d.view); }}>
    <circle r="48" style={{ fill: "var(--nb-fg)", opacity: 0.07 }} />
    {ends.map((e) => <g key={e.view} data-view={e.view} style={{ opacity: e.z < -0.01 ? 0.55 : 1 }}>
      <title>{lang === "ja" ? AXIS_VIEWS[e.view].ja : AXIS_VIEWS[e.view].en}</title>
      {e.label && <line x1="0" y1="0" x2={e.x} y2={e.y} style={{ stroke: e.tone, strokeWidth: 3 }} />}
      <circle cx={e.x} cy={e.y} r="11" style={{ fill: e.label ? e.tone : "var(--nb-panel)", stroke: e.tone, strokeWidth: 2 }} />
      {e.label && <text x={e.x} y={e.y} textAnchor="middle" dominantBaseline="central" style={{ fill: "var(--nb-panel)", fontSize: 13, fontWeight: 700 }}>{e.label}</text>}
    </g>)}
  </svg>;
}

/** The four handles under the axis ball (Blender's navigation gizmo): zoom and pan are dragged, projection and Fit are pressed. Fixed size and place (STAB1). */
/** What the handles need of a view: 3D controls have `toggleOrtho` / `state` too (the projection button shows only then); 2D views have zoom, pan and fit. */
export interface HandlesCtl { zoom(factor: number): void; pan(dx: number, dy: number): void; fit(): void; toggleOrtho?(): void; state?(): { ortho: boolean }; perspectiveOnly?: boolean }
function Handles({ ctl, fit }: { ctl: HandlesCtl; fit: boolean }) {
  const lang = useLang(), drag = useRef<{ x: number; y: number; kind: "zoom" | "pan" } | null>(null), ortho = ctl.state?.().ortho ?? false, projection = !ctl.perspectiveOnly && !!ctl.toggleOrtho;
  const L = (ja: string, en: string) => (lang === "ja" ? ja : en);
  const box: React.CSSProperties = { width: "var(--nb-ctl-h)", height: "var(--nb-ctl-h)", boxSizing: "border-box", padding: 0, display: "grid", placeItems: "center", cursor: "pointer", touchAction: "none", userSelect: "none",
    border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: "var(--nb-radius)", background: "color-mix(in srgb, var(--nb-fg) 10%, var(--nb-panel))", color: "var(--nb-fg)", font: "inherit", fontSize: "var(--nb-font-small)", lineHeight: 1 };
  const icon = (d: string) => <svg viewBox="0 0 16 16" width="1em" height="1em" aria-hidden style={{ fill: "none", stroke: "currentColor", strokeWidth: 1.4, strokeLinecap: "round", strokeLinejoin: "round" }}><path d={d} /></svg>;
  const dragProps = (kind: "zoom" | "pan") => ({
    onPointerDown: (e: React.PointerEvent) => { e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, kind }; },
    onPointerMove: (e: React.PointerEvent) => { const d = drag.current; if (!d || d.kind !== kind) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY; if (kind === "zoom") ctl.zoom(Math.exp(dy * 0.01)); else ctl.pan(dx, dy); },
    onPointerUp: () => { drag.current = null; }, onPointerCancel: () => { drag.current = null; },
  });
  return <div role="toolbar" aria-label={L("視点の操作", "View controls")} data-testid="view-gizmo-handles" style={{ display: "flex", gap: "var(--nb-space-1)", justifyContent: "center", lineHeight: 1, marginTop: "var(--nb-space-1)" }}>
    <button type="button" data-testid="view-gizmo-zoom" data-kind="drag" title={L("ズーム（上下にドラッグ）", "Zoom (drag up / down)")} aria-label={L("ズーム", "Zoom")} style={{ ...box, cursor: "ns-resize" }} {...dragProps("zoom")}>{icon("M7 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM10 10l4 4M5.5 7h3")}</button>
    <button type="button" data-testid="view-gizmo-pan" data-kind="drag" title={L("移動（ドラッグ）", "Pan (drag)")} aria-label={L("移動", "Pan")} style={{ ...box, cursor: "move" }} {...dragProps("pan")}>{icon("M8 2v12M2 8h12M8 2 6.5 3.5M8 2l1.5 1.5M8 14l-1.5-1.5M8 14l1.5-1.5M2 8l1.5-1.5M2 8l1.5 1.5M14 8l-1.5-1.5M14 8l-1.5 1.5")}</button>
    {projection && <button type="button" data-testid="view-gizmo-ortho" data-kind="action" aria-pressed={ortho} title={ortho ? L("平行投影（押すと透視）", "Orthographic (press for perspective)") : L("透視投影（押すと平行）", "Perspective (press for orthographic)")} aria-label={L("投影切替", "Projection")}
      onPointerDown={(e) => e.stopPropagation()} onClick={() => ctl.toggleOrtho?.()} style={box}>{ortho ? icon("M3 4h10v8H3ZM3 4l2-2h8M13 4l-2-2M13 12l-2-2M11 2v8H3") : icon("M2 13 6 4h4l4 9ZM6 4l2-2 2 2")}</button>}
    <button type="button" data-testid="view-gizmo-fit" data-kind="action" title={fit ? L("全体を表示（Home）", "Fit the whole scene (Home)") : L("初期の視点に戻す（Home）", "Back to the home view (Home)")} aria-label={L("全体表示", "Fit")}
      onPointerDown={(e) => e.stopPropagation()} onClick={() => ctl.fit()} style={box}>{icon("M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4M6 6h4v4H6Z")}</button>
  </div>;
}

export interface DomViewGizmoOptions {
  /** Show the zoom / pan / projection / Fit handles under the axis ball (default true). */
  handles?: boolean;
  /** The view has a whole-scene `bounds` (the Fit button then says so in its tooltip). */
  fit?: boolean;
  /** Place the gizmo itself in the top right corner of its (positioned) host, to the left of an open sidebar (`--nb-sidebar-w`, set by `domSidebar` on the host). */
  corner?: boolean;
}
/** `update()` after every camera change redraws the axes. */
export function domViewGizmo(ctl: Viewport3DControl, opt: DomViewGizmoOptions = {}): { el: HTMLDivElement; update(): void; dispose(): void } {
  const el = document.createElement("div"); el.style.lineHeight = "0"; el.style.width = "fit-content"; if (opt.corner) { el.style.position = "absolute"; el.style.top = "var(--nb-space-2)"; el.style.right = "calc(var(--nb-space-2) + var(--nb-sidebar-w, 0rem))"; el.style.zIndex = "3"; } const root = createRoot(el);
  const draw = () => root.render(<><Gizmo ctl={ctl} />{opt.handles !== false && <Handles ctl={ctl} fit={!!opt.fit} />}</>); draw();
  return { el, update: draw, dispose() { queueMicrotask(() => root.unmount()); } };
}

/** The zoom / pan / Fit handles of a 2D picture view (`attachViewport2D`), as under the 3D gizmo. `corner` places them in the top right of the positioned host, left of an open sidebar. */
export function domView2DHandles(ctl: Pick<HandlesCtl, "zoom" | "pan" | "fit">, opt: { corner?: boolean; fit?: boolean } = {}): { el: HTMLDivElement; dispose(): void } {
  const el = document.createElement("div"); el.style.lineHeight = "0"; el.style.width = "fit-content";
  if (opt.corner) { el.style.position = "absolute"; el.style.top = "var(--nb-space-2)"; el.style.right = "calc(var(--nb-space-2) + var(--nb-sidebar-w, 0rem))"; el.style.zIndex = "3"; }
  const root = createRoot(el); root.render(<Handles ctl={ctl} fit={opt.fit !== false} />);
  return { el, dispose() { queueMicrotask(() => root.unmount()); } };
}
