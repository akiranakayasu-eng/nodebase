// 実アプリの配置（アプリ共通の部品。アプリ名と既定の配置は makeLayout の引数で受ける）: ui-core（wasm、版固定）が配置の木を持ち、nodebase の各部品は橋経由でその枠に差し込む。
// App-side: ui-core owns the layout tree; nodebase's parts are plugged into its areas through the bridge.
// Neither nodebase's base packages nor ui-core import each other; only this app-kit file knows both. The app id and its standard arrangement are passed in by the app.
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { Graph, PanelDef } from "../../core/src";
import { tr, useLang, getLang } from "../../ui/src/i18n";
import { canvasActions } from "../../ui/src/canvasActions";
import { headerActions } from "../../ui/src/headerActions";
import { panelMin } from "../../ui/src/theme";
import { fitMinHeights, restoreFit, type FitMemory } from "./layoutMin";
import { panelSettingDefs } from "../../ui/src/panelPrefs";
import { PANEL_SETTINGS_EVENT } from "../../ui/src/PanelSettings";
import type { AppSlots } from "../../ui/src";
import { toUiCoreRegistry, toHostPanels, saveLayout, loadLayout, kindOf } from "./bridge";
import { getWorkspaces, workspaceDef, activeWorkspace, storedWorkspaceLayout, rememberWorkspaceLayout, resetWorkspace, WORKSPACE_EVENT, WORKSPACES_REGISTERED_EVENT, modeKindPoll, type WorkspaceDef } from "../../ui/src/workspaces";
// @ts-expect-error plain ES modules pinned from ui-core (see vendor/ui-core/VERSION)
import { loadCore } from "../vendor/ui-core/core.js";
// @ts-expect-error plain ES module pinned from ui-core
import { createAutosave } from "../vendor/ui-core/presets.js";
import uiCoreVersionText from "../vendor/ui-core/VERSION?raw";
// @ts-expect-error
import { createRenderer } from "../vendor/ui-core/render.js";
import wasmUrl from "../vendor/ui-core/ui_core.wasm?url";
import "../vendor/ui-core/ui-web.css";

/** Layout operations that move or resize panels (view panels show everything again after these). A divider drag ("resize") and tab activation are not in the list. */
const FIT_OPS = new Set(["moveTab", "dropTab", "dropTabWindow", "split", "splitTab", "join", "close", "closeTab", "setCollapsed", "swap", "setKind", "addTab"]);
export const RESET_EVENT = "nb-reset-layout";
const SLOTS = ["library", "canvas", "inspector", "scope", "header"] as const;
const TITLES: Record<(typeof SLOTS)[number], string> = { library: "Library", canvas: "Canvas", inspector: "Inspector", scope: "Scope", header: "Header" };
const ICONS: Record<(typeof SLOTS)[number], string> = { library: "☰", canvas: "⧉", inspector: "⚙", scope: "∿", header: "▭" };

/** Which build is running: the commit it was built from and the pinned ui-core version. Not drawn in the top bar any more (Akira 2026-12-15):
 *  it goes to the OS Window menu (an item you can click to copy) through `nodebaseWindow.setBuild`, to the window title, and to `<html data-build>`
 *  (browser builds, tests). A hidden `build-version` node keeps the text readable for tests. */
export function VersionLabel({ appName }: { appName?: string } = {}) {
  const rev = typeof __BUILD_REV__ === "string" ? __BUILD_REV__ : "dev";
  const m = /\b(\d+\.\d+\.\d+)\b/.exec(uiCoreVersionText); const core = m ? m[1] : "?";
  const text = `${rev} · ui-core ${core}`;
  useEffect(() => {
    document.title = appName || `nodebase ${rev}`; document.documentElement.dataset.build = text;
    (window as unknown as { nodebaseWindow?: { setBuild?(b: { rev: string; core: string; name?: string }): void } }).nodebaseWindow?.setBuild?.({ rev, core, name: appName });
  }, [rev, core, appName]);
  return <span data-testid="build-version" hidden>{text}</span>;
}

const DEFAULT_NOTE_CHARS = 26;
function defaultHeaderNote(): string {
  const rev = typeof __BUILD_REV__ === "string" ? __BUILD_REV__ : "dev";
  const m = /\b(\d+\.\d+\.\d+)\b/.exec(uiCoreVersionText);
  return `${rev} · ui-core ${m ? m[1] : "?"}`;
}

/** Kept so existing apps still compile: "Reset layout" is now one entry in the Header panel's ⋯ menu (not a top-bar button), so this renders nothing. */
export function ResetLayoutButton() { return null; }

/** Registry for loading a workspace's layout: the kinds the mode leaves out (`without`) need not be present. */
function wsRegistry(panels: Map<string, PanelDef>, d: WorkspaceDef | undefined) {
  const o: Record<string, any> = { ...regNow() }; for (const k of d?.without ?? []) o[k] = { ...(o[k] ?? {}), minInstances: 0 };
  return toUiCoreRegistry(panels, o);
}

/** A workspace's arrangement as ui-core layout JSON: its own `layout`, or built from the regions (`areas`). */
function wsInput(d: WorkspaceDef): unknown {
  if (d.layout) return d.layout;
  const a = d.areas!, ar = (k: string[]) => ({ tabs: k.map((x) => ({ id: `t-${kindOf(x)}`, kind: kindOf(x) })), active: 0, collapsed: false });
  let c: any = ar(a.main);
  if (a.top?.length) c = { axis: "v", ratio: a.topRatio ?? 0.2, a: ar(a.top), b: c };
  if (a.bottom?.length) c = { axis: "v", ratio: 1 - (a.bottomRatio ?? 0.28), a: c, b: ar(a.bottom) };
  if (a.left?.length) c = { axis: "h", ratio: a.leftRatio ?? 0.2, a: ar(a.left), b: c };
  if (a.right?.length) c = { axis: "h", ratio: 1 - (a.rightRatio ?? 0.25), a: c, b: ar(a.right) };
  return { version: 2, root: c };
}

/** Registry overrides: exactly one Canvas and one Header (the top bar is a panel; it can be folded and moved but never closed). */
const REG_BASE = { canvas: { minInstances: 1, maxInstances: 1 }, header: { minInstances: 1, maxInstances: 1, fixed: true }, library: { pin: true }, inspector: { pin: true } };
const regNow = () => (NO_HEADER ? { ...REG_BASE, header: { minInstances: 0, maxInstances: 1 } } : REG_BASE);
/** A layout saved before the header became a panel has none: put it on top (about 84px high), the way the top bar always was. */
let NO_HEADER = false;
function withHeader(l: any, height: number): any {
  if (NO_HEADER) return l;
  const has = (n: any): boolean => (n?.tabs ? n.tabs.some((t: { kind: string }) => t.kind === "header") : n?.axis ? has(n.a) || has(n.b) : false);
  if (!l?.root || has(l.root)) return l;
  return { ...l, root: { axis: "v", ratio: Math.min(0.3, 84 / Math.max(300, height)), a: area("header"), b: l.root } };
}
/** A window this narrow (px) shows every panel but the Header as tabs of one area; the saved arrangement is kept aside and comes back when the window widens. */
export const NARROW_MAX = 600;
function narrowLayout(l: any, height: number): any {
  const tabs: any[] = [], header: any[] = [];
  const walk = (n: any) => { if (n?.tabs) n.tabs.forEach((t: any) => (t.kind === "header" ? header : tabs).push(t)); else if (n?.axis) { walk(n.a); walk(n.b); } };
  walk(l?.root);
  const rank = (k: string) => { const i = ["library", "canvas", "inspector", "scope"].indexOf(k); return i < 0 ? 9 : i; };
  tabs.sort((a, b) => rank(a.kind) - rank(b.kind));
  const act = Math.max(0, tabs.findIndex((t) => t.kind === "canvas"));
  const body = { tabs, active: act, collapsed: false };
  if (!header.length) return { ...l, root: body };
  return { ...l, root: { axis: "v", ratio: Math.min(0.3, 84 / Math.max(300, height)), a: { tabs: header, active: 0, collapsed: false }, b: body } };
}
const area = (tab: string) => ({ tabs: [{ id: `t-${tab}`, kind: tab }], active: 0, collapsed: false });
/** The usual arrangement of the four base panels: [library | canvas | inspector] over scope. An app may pass its own instead. */
export const standardFourPanel = { version: 2, root: { axis: "v", ratio: 0.72, a: { axis: "h", ratio: 0.8, a: { axis: "h", ratio: 0.22, a: area("library"), b: area("canvas") }, b: area("inspector") }, b: area("scope") } };
/** What differs between apps: the id under which the layout is saved (`app.<appId>`), and the standard arrangement (ui-core layout JSON of the four base panels). */
export interface LayoutOptions { appId: string; standard: unknown;
  /** A simple app with no top bar: the Header panel is neither added to the layout nor required. Default false. */
  headerless?: boolean;
  /** Text shown (monospaced, fixed width) right after the Header tab, e.g. the app's version/revision. Default: build revision and ui-core version. */
  headerNote?: () => string; headerNoteChars?: number }
/** The layout of the base panels (library / canvas / inspector / scope) as a ui-core arrangement. */
export function makeLayout(graph: Graph, core: UiCore, opts: LayoutOptions): ((slots: AppSlots) => ReactNode) & { headerPanel?: boolean; headerless?: boolean } {
  NO_HEADER = !!opts.headerless;
  const UiCoreLayout = Object.assign(function UiCoreLayout(slots: AppSlots) { return <Host graph={graph} core={core} slots={slots} opts={opts} />; }, { headerPanel: !opts.headerless, headerless: !!opts.headerless });
  return UiCoreLayout;
}
/** The ui-core wasm wrapper (plain JS module, typed structurally here). */
export type UiCore = any;
/** Load the pinned ui-core wasm once. */
export async function loadUiCore(): Promise<UiCore> { return loadCore(await (await fetch(wasmUrl)).arrayBuffer()); }

function Host({ graph, core, slots, opts }: { graph: Graph; core: UiCore; slots: AppSlots; opts: LayoutOptions }) {
  const APP_ID = opts.appId, standard = opts.standard;
  const root = useRef<HTMLDivElement>(null);
  const lang = useLang(); const rend = useRef<{ setLang?(l: string): void } | null>(null);
  // ui-core's own texts follow the app's language (English default); the renderer re-renders its texts on change.
  useEffect(() => { rend.current?.setLang?.(lang); }, [lang]);
  const [boxes, setBoxes] = useState<Record<string, HTMLElement[]>>({});
  const [failed, setFailed] = useState<string | null>(null);
  // Plugin panels with slot "own" (OwnPanelSlot): each is a ui-core kind of its own, shown in its own area. One instance per kind unless the panel allows more (maxInstances): then each tab gets its own element (nodeFor).
  const ownList = slots.own ?? [], ownKey = ownList.map((o) => `${o.id}\u0000${o.title}`).join("|");
  const panels = useMemo(() => new Map<string, PanelDef>([...SLOTS.map((k): [string, PanelDef] => [k, { id: k, title: TITLES[k], icon: ICONS[k], minSize: { ...panelMin[k] }, ...(k === "canvas" ? { actions: canvasActions } : {}), ...(k === "header" ? { actions: headerActions, tabNote: opts.headerNote ?? defaultHeaderNote, tabNoteChars: opts.headerNoteChars ?? DEFAULT_NOTE_CHARS } : {}), slot: "side", mount: (c) => { setBoxes((b) => ({ ...b, [k]: [...(b[k] ?? []), c as HTMLElement] })); return () => setBoxes((b) => ({ ...b, [k]: (b[k] ?? []).filter((x) => x !== c) })); } }]), ...ownList.map((o): [string, PanelDef] => [o.id, { id: o.id, title: o.title, icon: o.icon, minSize: o.minSize ?? { w: 240, h: 160 }, slot: "own", minInstances: 0, maxInstances: o.maxInstances === undefined ? 1 : o.maxInstances, mount: (c, _api, inst) => { const key = `own:${o.id}`; if (inst?.tabId) (c as HTMLElement).dataset.nbTab = inst.tabId; setBoxes((b) => ({ ...b, [key]: [...(b[key] ?? []), c as HTMLElement] })); return () => setBoxes((b) => ({ ...b, [key]: (b[key] ?? []).filter((x) => x !== c) })); } }])]),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ownKey]);
  useEffect(() => {
    let fsFlush: (() => void) | undefined; let dead = false; let ro: ResizeObserver | undefined; let mo: MutationObserver | undefined; let hro: ResizeObserver | undefined; let narrow = false; let saved: any = null; let r: { destroy(): void; setLayout(l: unknown): void } | undefined; let tooNew = false; const fitMem: FitMemory = new Map(); let modeSync: () => void = () => {}; let unfit: (() => void) | undefined;
    // ui-core's autosave: the arrangement survives a reload even before any file is saved (a layout stored in the opened file wins).
    const auto = createAutosave({ storage: (() => { try { return window.localStorage; } catch { return null; } })(), key: `nodebase.layout.${APP_ID}` });
    const reset = () => { if (!r) return; if (getWorkspaces().length) { resetWorkspace(); return; } const s = withHeader(core.loadLayout({ input: standard, registry: toUiCoreRegistry(panels, regNow()), standard }).layout, root.current?.clientHeight ?? 800); tooNew = false; fitMem.clear(); saved = s; r.setLayout(narrow ? narrowLayout(s, root.current?.clientHeight ?? 800) : s); saveLayout(graph, APP_ID, s); auto.save(s); };
    window.addEventListener(RESET_EVENT, reset);
    // A working mode (workspace) was chosen or reset: show its arrangement (the one the user left there, else the registered one).
    const onWs = (e: Event) => { if (!r) return; modeSync(); const id = (e as CustomEvent).detail?.id as string; const d = workspaceDef(id); if (!d) return; const mine = (e as CustomEvent).detail?.reset ? undefined : storedWorkspaceLayout(id); const h = root.current?.clientHeight ?? 800; const l = withHeader(core.loadLayout({ input: withHeader(mine ?? wsInput(d), h), registry: wsRegistry(panels, d), standard }).layout, h); tooNew = false; fitMem.clear(); saved = l; r.setLayout(narrow ? narrowLayout(l, h) : l); saveLayout(graph, APP_ID, l); auto.save(l); rememberWorkspaceLayout(l, id); window.dispatchEvent(new Event("nodebase:fit-view")); for (const ms of [0, 120, 500]) setTimeout(() => window.dispatchEvent(new Event("nodebase:header-fit")), ms); };
    window.addEventListener(WORKSPACE_EVENT, onWs);
    const onWsReg = () => { if (!r) return; modeSync(); r.setLayout((r as unknown as { layout: unknown }).layout); };
    window.addEventListener(WORKSPACES_REGISTERED_EVENT, onWsReg);
    // A file was opened into this graph: show the arrangement saved in it (or the standard one).
    const reload = () => { if (!r) return; if (getWorkspaces().length && workspaceDef(activeWorkspace())) { onWs(new CustomEvent(WORKSPACE_EVENT, { detail: { id: activeWorkspace() } })); return; } /* with working modes the screen after opening / restoring is the one choosing the current mode again shows (never another mode's arrangement) */ const l = core.loadLayout({ input: loadLayout(graph, APP_ID) ?? standard, registry: toUiCoreRegistry(panels, regNow()), standard }); tooNew = !!l.tooNew; fitMem.clear(); saved = withHeader(l.layout, root.current?.clientHeight ?? 800); r.setLayout(narrow ? narrowLayout(saved, root.current?.clientHeight ?? 800) : saved); };
    window.addEventListener("nodebase:graph-replaced", reload);
    (async () => {
      try {
        const reg = toUiCoreRegistry(panels, regNow());
        // Kinds a mode declares in `panels` are offered only in that mode (ui-core poll on the live context).
        const ctx = { workspace: activeWorkspace() }; const basePoll = new Map<string, unknown>(reg.map((k: any) => [k.kind, k.poll ?? null]));
        const syncModes = () => { ctx.workspace = activeWorkspace(); for (const k of reg as any[]) { const m = modeKindPoll(k.kind, getWorkspaces(), kindOf), b = basePoll.get(k.kind) ?? null; k.poll = m ? (b ? { all: [b, m] } : m) : b; } };
        syncModes(); modeSync = syncModes;
        const wsd = workspaceDef(activeWorkspace()); const loaded = core.loadLayout({ input: loadLayout(graph, APP_ID) ?? (wsd ? withHeader(storedWorkspaceLayout(wsd.id) ?? wsInput(wsd), root.current?.clientHeight || 800) : auto.load()) ?? standard, registry: wsd ? wsRegistry(panels, wsd) : reg, standard });
        if (dead || !root.current) return;
        // A layout saved by a newer ui-core is shown as the standard one and never overwritten.
        tooNew = !!loaded.tooNew;
        r = rend.current = createRenderer({ lang: getLang(), core, registry: reg, context: ctx, panels: toHostPanels(panels, () => ({}) as never), root: root.current, layout: withHeader(loaded.layout, root.current.clientHeight || 800), extraItems: [{ id: "adjust-ui", icon: "⇄", ja: "UI を調整（Ctrl+Shift+E）", en: "Adjust UI (Ctrl+Shift+E)", onSelect: () => { root.current?.querySelector("details.uw-more[open]")?.removeAttribute("open"); window.dispatchEvent(new Event("nodebase:adjust-ui")); } }, { id: "panel-settings", icon: "⚙", ja: "このパネルの設定…", en: "Panel settings…", onSelect: (path: string) => { const lay = (rend.current as unknown as { layout?: { root: unknown } } | null)?.layout; let n = lay?.root as { tabs?: { kind: string }[]; active?: number; a?: unknown; b?: unknown } | undefined; for (const c of path) n = (n as Record<string, unknown>)?.[c] as typeof n; root.current?.querySelector("details.uw-more[open]")?.removeAttribute("open"); const kind = n?.tabs?.[n.active ?? 0]?.kind; const el = root.current?.querySelector(`[data-path="${path}"] .uw-tabs`) as HTMLElement | null; const b = el?.getBoundingClientRect(); if (kind) window.dispatchEvent(new CustomEvent(PANEL_SETTINGS_EVENT, { detail: { kind, x: (b?.right ?? 200) - 270, y: (b?.bottom ?? 60) + 2 } })); } }, { id: "reset-layout", icon: "⊞", ja: "配置を最初に戻す", en: "Reset layout", when: (_p: string, a: { tabs: { kind: string }[] }) => a.tabs.some((t) => t.kind === "header"), onSelect: () => window.dispatchEvent(new Event(RESET_EVENT)) }], onChange: (l: unknown, op?: { type?: string }) => { if (narrow) { /* the tab arrangement of a narrow window is derived: never stored */ } else if (!tooNew) { /* a fit to a small window is not the arrangement the person made: keep it out of what is saved (a move or close changes the paths, so then the shown one is kept) */ const keep = op?.type && FIT_OPS.has(op.type) ? (fitMem.clear(), l as any) : restoreFit(l as any, fitMem); saved = keep; saveLayout(graph, APP_ID, keep); auto.save(keep); if (getWorkspaces().length) rememberWorkspaceLayout(keep); } /* a panel was moved/added/closed/folded: ask view panels to show everything (a manual divider drag keeps the zoom) */ if (op?.type && FIT_OPS.has(op.type)) window.dispatchEvent(new Event("nodebase:fit-view")); } });
        saved = loaded.layout;
        // While something is full screen (a 3D view), ui-core must not re-attach panels: that would take the full-screen element out of the page and end full screen. Layout changes (window resize, mode change) wait and the latest one is applied once, after full screen ends.
        { const inner = r!.setLayout.bind(r); let held: unknown; let has = false; r!.setLayout = (l: unknown) => { if (typeof document !== "undefined" && document.fullscreenElement) { held = l; has = true; return; } has = false; inner(l); };
          fsFlush = () => { if (!document.fullscreenElement && has) { has = false; inner(held); window.dispatchEvent(new Event("nodebase:fit-view")); } }; document.addEventListener("fullscreenchange", fsFlush); }
        const rr = r!, el = root.current;
        const sync = () => {
          const w = el.clientWidth, h = el.clientHeight || 800;
          if (w > 0 && w <= NARROW_MAX && !narrow) { narrow = true; el.classList.add("nb-narrowtabs"); saved = restoreFit((rr as any).layout, fitMem); rr.setLayout(narrowLayout(saved, h)); }
          else if (w > NARROW_MAX && narrow) { narrow = false; el.classList.remove("nb-narrowtabs"); rr.setLayout(saved); }
        };
        // The Header (a fixed top strip) must show all its rows: when its buttons wrap to more rows (a bigger UI size, a narrower window, extra buttons)
        // and the strip is too low, make the strip taller (never shorter; the user's own drag is not undone).
        let raf = 0; let retries = 0; let watched: HTMLElement | null = null;
        const growHeader = () => {
          raf = 0; if (narrow || dead) return;
          const lay = (rr as any).layout, rt = lay?.root;
          if (!rt || rt.axis !== "v" || rt.a?.axis || !rt.a?.tabs?.every((t: any) => t.kind === "header") || rt.a.collapsed) return;
          const area = el.querySelector('.uw-area[data-path="a"]') as HTMLElement | null, body = area?.querySelector(".uw-body") as HTMLElement | null, bar = body?.querySelector(".nb-topbar") as HTMLElement | null;
          if (!area || !body || !bar) return;
          if (watched !== bar) { watched = bar; hro?.disconnect(); hro = new ResizeObserver(sched); hro.observe(bar); hro.observe(body); }
          const have = area.getBoundingClientRect().height, need = bar.getBoundingClientRect().height + (have - body.clientHeight), total = el.clientHeight;
          // Follow the bar's height; leave it alone within 1.5px only while the bar really fits (a 1px shortfall shows a thin scrollbar at the right edge, so that is fixed too).
          const fits = bar.getBoundingClientRect().height <= body.getBoundingClientRect().height + 0.01;
          if (fits) retries = 0;
          if (!total || (fits && Math.abs(need - have) <= 1.5)) return;
          const ratio = Math.min(0.45, (need + (fits ? 0 : 0.5)) / total); if (Math.abs(ratio - rt.ratio) < 0.001) return;
          const next = { ...lay, root: { ...rt, ratio } }; saved = restoreFit(next, fitMem); rr.setLayout(next);
          if (!fits && retries++ < 4) setTimeout(sched, 120); // the bar may still be settling (fonts, the mode bar): look again
        };
        // A short window must not squeeze an area (e.g. the bottom tab row) to nothing: ui-core's drag limits do not apply to a window resize, so raise the split ratios where an area is below its panel's minimum (see layoutMin.ts).
        const minByKind = new Map<string, number>((reg as any[]).map((k) => [k.kind, Number(k.minSize?.h ?? 0)]));
        const fitMins = () => { if (narrow || dead || (typeof document !== "undefined" && document.fullscreenElement)) return; const lay = (rr as any).layout; if (!lay?.root || !el.clientHeight) return; const next = fitMinHeights(lay, el.clientHeight, (k) => minByKind.get(k) ?? 0, undefined, fitMem); if (next !== lay) { rr.setLayout(next); } saved = restoreFit(next, fitMem); };
        const sched = () => { if (!raf) raf = requestAnimationFrame(() => { growHeader(); fitMins(); }); };
        ro = new ResizeObserver(() => { sync(); sched(); }); ro.observe(el); sync(); sched();
        mo = new MutationObserver(sched); mo.observe(document.documentElement, { attributes: true, attributeFilter: ["style"] });
        window.addEventListener("nodebase:header-fit", sched); unfit = () => window.removeEventListener("nodebase:header-fit", sched);
      } catch (e) { setFailed(String(e)); }
    })();
    return () => { dead = true; unfit?.(); ro?.disconnect(); mo?.disconnect(); hro?.disconnect(); rend.current = null; window.removeEventListener(RESET_EVENT, reset); window.removeEventListener(WORKSPACE_EVENT, onWs); window.removeEventListener(WORKSPACES_REGISTERED_EVENT, onWsReg); window.removeEventListener("nodebase:graph-replaced", reload); if (fsFlush) document.removeEventListener("fullscreenchange", fsFlush); r?.destroy(); };
  }, [graph, core, panels]);
  return <>
    <style>{CSS}</style>
    <div ref={root} data-testid="uicore-root" style={{ position: "absolute", inset: 0, display: "flex" }} />
    {failed && <div role="alert" style={{ position: "absolute", top: 8, left: 8, color: "var(--nb-warn)" }}>配置を読み込めませんでした / Layout failed: {failed}</div>}
    {ownList.flatMap((o) => (boxes[`own:${o.id}`] ?? []).map((box, i) => createPortal(<div style={{ position: "absolute", inset: 0 }}>{o.nodeFor && box.dataset.nbTab ? o.nodeFor(box.dataset.nbTab) : o.node}</div>, box, `own-${o.id}-${box.dataset.nbTab ?? i}`)))}
    {SLOTS.flatMap((k) => (boxes[k] ?? []).map((box, i) => createPortal(<div style={{ position: "absolute", inset: 0, overflow: k === "canvas" ? "hidden" : "auto" }}>{slots[k]}</div>, box, `${k}-${i}`)))}
  </>;
}

// ui-core's own stylesheet does the layout; we only map its colour variables to nodebase's theme.
const CSS = `/* narrow window: ui-core stacks areas 60vh each; we show Header over one tabbed area instead */
[data-testid=uicore-root].nb-narrowtabs.uw-narrow{overflow:hidden}
[data-testid=uicore-root].nb-narrowtabs.uw-narrow>.uw-split{min-block-size:0;block-size:100%;flex:1 1 0!important}
[data-testid=uicore-root].nb-narrowtabs.uw-narrow .uw-area{flex:1 1 0!important;block-size:auto;min-block-size:0}
[data-testid=uicore-root].nb-narrowtabs.uw-narrow .uw-area[data-path="a"]{flex:0 0 calc(var(--uw-header-h,1.5rem) * 3.7)!important}
[data-testid=uicore-root]{color-scheme:inherit}
[data-testid=uicore-root] .uw-area,[data-testid=uicore-root] .uw-split{color-scheme:inherit}
[data-testid=uicore-root]>*{flex:1;min-width:0;min-height:0}.uw-content{position:relative;height:100%}[data-testid=uicore-root] .uw-kind-btn .uw-ico{font-size:16px}[data-testid=uicore-root] .uw-kind-btn .uw-caret{font-size:13px;margin-left:2px}`;
