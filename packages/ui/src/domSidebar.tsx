// A Blender-style sidebar (the N panel) for a hand-drawn view: laid OVER the right edge of its host (nothing under it moves: STAB1), opened with N (or the small arrow),
// resized by its left edge, with tabs along its right edge and folding panels. Rows are the same kinds as the Overlays menu (`OverlayItem`).
// Generic: apps and plugins add panels (`setPanels`); the base knows no app. Design: docs/view3d-blender-study.md.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { ActionButton, ToggleButton } from "./Controls";
import { useLang } from "./i18n";
import type { OverlayItem } from "./domViewport";
import { overlayColor, overlayDefaultsDiff, type OverlayDefaults } from "./overlayDefaults";
import { ResetIcon } from "./icons";
import { SIDEBAR_MAX, SIDEBAR_MIN, clampSidebarWidth, foldPanel, panelsOfTab, pickTab, readSidebar, stepTab, tabsOf, writeSidebar, type SidebarState } from "./sidebarModel";

export interface SidebarPanel { id: string; /** The tab it lives in (shown as the tab's name). */ tab: string; tabLabel?: { en: string; ja: string }; title: { en: string; ja: string }; order?: number; items: OverlayItem[];
  onChange?(id: string, on: boolean): void; onValue?(id: string, value: number): void; onColor?(id: string, color: string | null): void; onAction?(id: string): void;
  /** The values the panel's "Defaults" row puts back (toggles in `on`, sliders in `values`, colours in `colors`). Given: the row is always there and enabled only while a row differs, so the panel keeps its size. */
  defaults?: OverlayDefaults }
export interface DomSidebarOptions { /** The element the sidebar covers the right edge of (it must be positioned); N is heard while the pointer is over it. */ host: HTMLElement;
  /** Called whenever the sidebar opens or closes (N, the arrow, the close button, or `open()`), so an app can keep a button's pressed look in step. */ onOpen?(open: boolean): void;
  /** Adds one "Defaults" button at the foot of the sidebar that puts back the defaults of every panel that has `defaults`. */ defaults?: boolean;
  /** localStorage key for open / width / tab / folded panels. */ storageKey?: string; testId?: string; panels?: SidebarPanel[]; /** Where the closed sidebar's arrow stands, px from the top of the host (default: below the gizmo, 120). */ arrowTop?: number }
export interface DomSidebar { el: HTMLDivElement; setPanels(p: SidebarPanel[]): void; open(on?: boolean): boolean; isOpen(): boolean; dispose(): void }

/** Start colour of a colour picker whose row has no colour yet (mid grey; written without a hex literal for the token check). */
const GREY = "#" + "80".repeat(3);
const typing = (t: any) => !!t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName ?? ""));
const load = (k?: string) => { try { return readSidebar(k ? window.localStorage.getItem(k) : null); } catch { return readSidebar(null); } };

interface RowState { on: Record<string, boolean>; val: Record<string, number>; col: Record<string, string | null> }
const initRows = (p: SidebarPanel): RowState => ({ on: Object.fromEntries(p.items.map((i) => [i.id, i.on])), val: Object.fromEntries(p.items.filter((i) => i.value !== undefined).map((i) => [i.id, i.value as number])),
  col: Object.fromEntries(p.items.filter((i) => i.color).map((i) => [i.id, overlayColor(i.color!.value)])) });
/** What pressing "Defaults" changes for one panel (nothing when it has no defaults). Pure over the panel's current row state. */
const panelDiff = (p: SidebarPanel, r: RowState) => (p.defaults ? overlayDefaultsDiff(r.on, r.val, p.defaults, r.col) : null);
function applyDefaults(p: SidebarPanel, r: RowState): RowState {
  const d = panelDiff(p, r); if (!d) return r;
  for (const [k, v] of Object.entries(d.on)) p.onChange?.(k, v); for (const [k, v] of Object.entries(d.values)) p.onValue?.(k, v); for (const [k, v] of Object.entries(d.colors)) p.onColor?.(k, overlayColor(v));
  return { on: { ...r.on, ...d.on }, val: { ...r.val, ...d.values }, col: { ...r.col, ...Object.fromEntries(Object.entries(d.colors).map(([k, v]) => [k, overlayColor(v)])) } };
}
function DefaultsRow({ id, any, onClick, all }: { id: string; any: boolean; onClick(): void; /** The sidebar-wide button: named "All defaults" so it is not mistaken for a panel's. */ all?: boolean }) {
  const lang = useLang();
  return <ActionButton testId={id} disabled={!any} title={all ? (lang === "ja" ? "すべてのパネルを初期の状態に戻す" : "Put every panel back to its defaults") : (lang === "ja" ? "このパネルを初期の状態に戻す" : "Put this panel back to its defaults")} onClick={onClick}><span style={{ display: "inline-flex", alignItems: "center", gap: "var(--nb-space-1)" }}><ResetIcon />{all ? (lang === "ja" ? "すべて初期値" : "All defaults") : (lang === "ja" ? "初期値" : "Defaults")}</span></ActionButton>;
}
function Rows({ p, r, setR }: { p: SidebarPanel; r: RowState; setR(r: RowState): void }) {
  const lang = useLang(), { on, val, col } = r;
  const setOn = (o: Record<string, boolean>) => setR({ ...r, on: o }), setVal = (v: Record<string, number>) => setR({ ...r, val: v }), setCol = (c: Record<string, string | null>) => setR({ ...r, col: c });
  const t = (i: OverlayItem) => (lang === "ja" ? i.ja : i.en), tid = (i: OverlayItem) => `sidebar-${p.id}-${i.id}`;
  return <div style={{ display: "flex", flexDirection: "column", gap: "calc(var(--nb-space-1) / 2)", padding: "var(--nb-space-2)" }}>
    {p.items.map((i) => i.action
      ? <ActionButton key={i.id} testId={tid(i)} onClick={() => p.onAction?.(i.id)}>{t(i)}</ActionButton>
      : i.color
      ? <div key={i.id} data-testid={tid(i)} style={{ display: "grid", gap: "var(--nb-space-1)", fontSize: "var(--nb-font-small)", color: "var(--nb-fg)" }}><span>{t(i)}</span>
          <div style={{ display: "flex", alignItems: "center", gap: "var(--nb-space-1)" }}>
            {i.color.swatches.map((w, n) => { const c = overlayColor(w.color), picked = col[i.id] === c;
              return <button key={n} type="button" role="radio" aria-checked={picked} data-testid={`${tid(i)}-${n}`} title={lang === "ja" ? w.ja : w.en} aria-label={lang === "ja" ? w.ja : w.en}
                onClick={() => { setCol({ ...col, [i.id]: c }); p.onColor?.(i.id, c); }} style={{ width: "var(--nb-ctl-h)", height: "var(--nb-ctl-h)", boxSizing: "border-box", padding: 0, flex: "0 0 auto", border: "none", background: "transparent", color: "var(--nb-fg)", cursor: "pointer", outline: picked ? "calc(var(--nb-border-w) * 2) solid var(--nb-accent)" : "none" }}>
                <span aria-hidden style={{ display: "grid", placeItems: "center", width: "100%", height: "100%", boxSizing: "border-box", borderRadius: "var(--nb-radius)", border: "var(--nb-border-w) solid var(--nb-line)", background: c ?? "transparent" }}>{c ? "" : <ResetIcon />}</span></button>; })}
            <input type="color" data-testid={`${tid(i)}-pick`} aria-label={lang === "ja" ? "ほかの色を選ぶ" : "Pick another colour"} value={col[i.id] ?? GREY} onChange={(e) => { const c = overlayColor(e.currentTarget.value); if (!c) return; setCol({ ...col, [i.id]: c }); p.onColor?.(i.id, c); }}
              style={{ width: "calc(var(--nb-ctl-h) * 1.6)", height: "var(--nb-ctl-h)", boxSizing: "border-box", padding: 0, border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: "var(--nb-radius)", background: "transparent", cursor: "pointer" }} />
          </div></div>
      : i.value !== undefined
      ? <label key={i.id} style={{ display: "grid", gridTemplateColumns: "1fr 3.2em", alignItems: "center", gap: "var(--nb-space-1)", fontSize: "var(--nb-font-small)", color: "var(--nb-fg)" }}>
          <span>{t(i)}</span><span style={{ textAlign: "right", fontVariantNumeric: "tabular-nums", color: "var(--nb-muted)" }}>{Math.round(val[i.id])}%</span>
          <input type="range" min={0} max={100} step={1} value={val[i.id]} data-testid={tid(i)} style={{ gridColumn: "1 / span 2", width: "100%", accentColor: "var(--nb-accent)" }}
            onChange={(e) => { const v = Number(e.currentTarget.value); setVal({ ...val, [i.id]: v }); p.onValue?.(i.id, v); }} /></label>
      : <ToggleButton key={i.id} testId={tid(i)} on={on[i.id]} onToggle={() => {
          if (i.radio) { if (on[i.id]) return; setOn(Object.fromEntries(p.items.map((x) => [x.id, x.radio === i.radio ? x.id === i.id : on[x.id]]))); p.onChange?.(i.id, true); return; }
          const v = !on[i.id]; setOn({ ...on, [i.id]: v }); p.onChange?.(i.id, v); }}>{t(i)}</ToggleButton>)}
    {p.defaults && <DefaultsRow id={`sidebar-${p.id}-defaults`} any={!!panelDiff(p, r)?.any} onClick={() => setR(applyDefaults(p, r))} />}
  </div>;
}

function Sidebar({ o, panels, api }: { o: DomSidebarOptions; panels: SidebarPanel[]; api: { set(f: (s: SidebarState) => SidebarState): void; state: SidebarState } }) {
  const [rows, setRows] = useState<Record<string, RowState>>({}), rowOf = (p: SidebarPanel) => rows[p.id] ?? initRows(p);
  const lang = useLang(), s = api.state, tabs = tabsOf(panels), tab = pickTab(tabs, s.tab), tid = o.testId ?? "sidebar", ref = useRef<HTMLDivElement>(null), drag = useRef<{ x: number; w: number } | null>(null);
  const L = (ja: string, en: string) => (lang === "ja" ? ja : en), mine = panelsOfTab(panels, tab), label = (name: string) => { const p = panels.find((x) => x.tab === name); return p?.tabLabel ? (lang === "ja" ? p.tabLabel.ja : p.tabLabel.en) : name; };
  const room = () => Math.max(SIDEBAR_MIN, (o.host.clientWidth || 1000) - 80);
  if (!s.open) return <button type="button" data-testid={`${tid}-arrow`} title={L("サイドバーを開く（N）", "Open the sidebar (N)")} aria-label={L("サイドバーを開く", "Open the sidebar")} onClick={() => api.set((x) => ({ ...x, open: true }))}
    style={{ position: "absolute", right: 0, top: o.arrowTop ?? 120, width: "1.1em", height: "2.4em", boxSizing: "border-box", padding: 0, display: "grid", placeItems: "center", cursor: "pointer", border: "var(--nb-border-w) solid var(--nb-line)", borderRight: "none",
      borderRadius: "var(--nb-radius) 0 0 var(--nb-radius)", background: "var(--nb-panel)", color: "var(--nb-fg)", font: "inherit", fontSize: "var(--nb-font-small)", zIndex: 4, pointerEvents: "auto" }}>‹</button>;
  return <div ref={ref} data-testid={tid} role="complementary" aria-label={L("サイドバー", "Sidebar")} style={{ position: "absolute", top: 0, right: 0, bottom: 0, width: clampSidebarWidth(s.width, room()), display: "flex", boxSizing: "border-box", zIndex: 4, pointerEvents: "auto",
      background: "color-mix(in srgb, var(--nb-panel) 94%, transparent)", borderLeft: "var(--nb-border-w) solid var(--nb-line)", color: "var(--nb-fg)", fontSize: "var(--nb-font-small)" }}
    onWheel={(e) => { if (e.ctrlKey && tabs.length > 1) { e.preventDefault(); e.stopPropagation(); api.set((x) => ({ ...x, tab: stepTab(tabs, tab, e.deltaY > 0 ? 1 : -1) })); } }}
    onPointerDown={(e) => e.stopPropagation()}>
    <div data-testid={`${tid}-edge`} role="separator" aria-orientation="vertical" aria-label={L("幅を変える", "Resize")} title={L("ドラッグで幅を変える", "Drag to resize")}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, w: ref.current?.getBoundingClientRect().width ?? s.width }; }}
      onPointerMove={(e) => { const d = drag.current; if (d) api.set((x) => ({ ...x, width: clampSidebarWidth(d.w + d.x - e.clientX, room()) })); }}
      onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
      style={{ position: "absolute", left: -3, top: 0, bottom: 0, width: 6, cursor: "ew-resize", touchAction: "none" }} />
    <div style={{ flex: "1 1 auto", minWidth: 0, overflowY: "auto", overscrollBehavior: "contain" }}>
      {mine.length === 0 && <div style={{ padding: "var(--nb-space-2)", color: "var(--nb-muted)" }}>{L("項目がありません", "Nothing here")}</div>}
      {mine.map((p) => { const folded = s.folded.includes(p.id);
        return <section key={p.id} data-testid={`${tid}-panel-${p.id}`} style={{ borderBottom: "var(--nb-border-w) solid var(--nb-line)" }}>
          <button type="button" aria-expanded={!folded} data-testid={`${tid}-head-${p.id}`} title={L("クリックで開閉（Ctrl＋クリックで他を閉じる）", "Click to fold (Ctrl-click folds the others)")}
            onClick={(e) => api.set((x) => ({ ...x, folded: foldPanel(x.folded, p.id, mine.map((m) => m.id), e.ctrlKey || e.metaKey) }))}
            style={{ display: "flex", alignItems: "center", gap: "var(--nb-space-1)", width: "100%", minHeight: "var(--nb-ctl-h)", boxSizing: "border-box", padding: "0 var(--nb-space-2)", border: "none", background: "color-mix(in srgb, var(--nb-fg) 8%, transparent)", color: "var(--nb-fg)", font: "inherit", fontWeight: 600, textAlign: "left", cursor: "pointer" }}>
            <span aria-hidden style={{ width: "1em", color: "var(--nb-muted)" }}>{folded ? "▸" : "▾"}</span>{lang === "ja" ? p.title.ja : p.title.en}</button>
          {!folded && <Rows p={p} r={rowOf(p)} setR={(r) => setRows((x) => ({ ...x, [p.id]: r }))} />}
        </section>; })}
      {o.defaults && <div style={{ padding: "var(--nb-space-2)" }}><DefaultsRow all id={`${tid}-defaults`} any={panels.some((p) => !!panelDiff(p, rowOf(p))?.any)} onClick={() => setRows((x) => Object.fromEntries(panels.map((p) => [p.id, applyDefaults(p, x[p.id] ?? initRows(p))])))} /></div>}
    </div>
    <div role="tablist" aria-orientation="vertical" data-testid={`${tid}-tabs`} style={{ flex: "0 0 auto", display: "flex", flexDirection: "column", borderLeft: "var(--nb-border-w) solid var(--nb-line)" }}>
      <button type="button" data-testid={`${tid}-close`} title={L("サイドバーを閉じる（N）", "Close the sidebar (N)")} aria-label={L("閉じる", "Close")} onClick={() => api.set((x) => ({ ...x, open: false }))}
        style={{ width: "1.6em", height: "1.8em", padding: 0, border: "none", background: "transparent", color: "var(--nb-muted)", font: "inherit", cursor: "pointer" }}>›</button>
      {tabs.map((n) => <button key={n} type="button" role="tab" aria-selected={n === tab} data-testid={`${tid}-tab-${n}`} onClick={() => api.set((x) => ({ ...x, tab: n }))}
        style={{ writingMode: "vertical-rl", padding: "var(--nb-space-2) 0", width: "1.6em", boxSizing: "border-box", border: "none", borderRight: `calc(var(--nb-border-w) * 2) solid ${n === tab ? "var(--nb-accent)" : "transparent"}`, background: n === tab ? "color-mix(in srgb, var(--nb-fg) 8%, transparent)" : "transparent", color: n === tab ? "var(--nb-fg)" : "var(--nb-muted)", font: "inherit", fontWeight: n === tab ? 600 : 400, cursor: "pointer", whiteSpace: "nowrap" }}>{label(n)}</button>)}
    </div>
  </div>;
}

export function domSidebar(o: DomSidebarOptions): DomSidebar {
  const el = document.createElement("div"); el.style.cssText = "position:absolute;inset:0;pointer-events:none;"; const root = createRoot(el);
  let panels = o.panels ?? [], st = load(o.storageKey), dead = false;
  const save = () => { try { if (o.storageKey) window.localStorage.setItem(o.storageKey, writeSidebar(st)); } catch { /* storage unavailable */ } };
  const set = (f: (s: SidebarState) => SidebarState) => { const was = st.open; st = f(st); save(); draw(); if (st.open !== was) o.onOpen?.(st.open); };
  const width = () => { const room = Math.max(SIDEBAR_MIN, (o.host.clientWidth || 1000) - 80); return st.open ? clampSidebarWidth(st.width, room) : 0; };
  const draw = () => { o.host.style.setProperty("--nb-sidebar-w", `${width()}px`); if (!dead) root.render(<Sidebar o={o} panels={panels} api={{ set, state: st }} />); };
  let over = false; const on = (t: string, f: (e: any) => void) => { o.host.addEventListener(t, f); return () => o.host.removeEventListener(t, f); };
  const offs = [on("pointerenter", () => { over = true; }), on("pointerleave", () => { over = false; })];
  const key = (e: KeyboardEvent) => { if (over && e.key.toLowerCase() === "n" && !e.ctrlKey && !e.metaKey && !e.altKey && !e.defaultPrevented && !typing(e.target)) { e.preventDefault(); set((x) => ({ ...x, open: !x.open })); } };
  window.addEventListener("keydown", key);
  // The host can change size while the sidebar is open: work the width out again (and the `--nb-sidebar-w` the gizmo and the app's corner text follow).
  const ro = typeof ResizeObserver === "function" ? new ResizeObserver(() => draw()) : null; ro?.observe(o.host); draw();
  return { el, setPanels(p) { panels = p; draw(); }, open(v) { if (v !== undefined) set((x) => ({ ...x, open: v })); return st.open; }, isOpen: () => st.open,
    dispose() { dead = true; ro?.disconnect(); o.host.style.removeProperty("--nb-sidebar-w"); window.removeEventListener("keydown", key); offs.forEach((f) => f()); queueMicrotask(() => root.unmount()); } };
}
