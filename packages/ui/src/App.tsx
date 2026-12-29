import { HostInfoContext } from "./hostInfo";
import { AdjustMode, ADJUST_STYLE } from "./adjustMode";
import { PanelSettings } from "./PanelSettings";
import { setViewPrefs, getViewPrefs } from "./viewPrefs";
import { tr, useLang, startDomTranslation } from "./i18n";
import { useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from "react";
import { GROUP_PREFIX, runIOTick, runIOStop, createEngine, createHistory, linkedParams, createHost, saveGraph, loadGraph, expandGroups, expandGroupsEx, groupPorts, type Graph, type GroupDef, type HelpExample, type Registry, type HostEvent, type JobFn } from "../../core/src";
import { DebugPanel, type DebugInfo } from "./DebugPanel";
import { clear, type Selection } from "../../ui-model/src";
import { HelpSection, insertExample } from "./HelpSection";
import { Shortcuts } from "./Shortcuts";
import { RfCanvas as NodeEditor } from "./RfCanvas";
import { Inspector } from "./Inspector";
import type { AddFrom, Placing } from "./NodeCanvas";
import { TopBar } from "./TopBar";
import { STOP_ALL_EVENT } from "./headerActions";
import { runStopHooks } from "./stopHooks";
import { AddNodeMenu, placeNode } from "./AddNodeMenu";
import { ContextMenu, type ContextItem, type ContextTarget } from "./ContextMenu";
export type { ContextItem, ContextTarget } from "./ContextMenu";
import { copySelection, pasteClip, duplicateSelection } from "./clipboard";
import { Library } from "./Library";
import { Scope, SCOPE_LEN, SCOPE_MAX_ROWS, SCOPE_MAX_CH, type ScopeExtra } from "./Scope";
import type { HeaderOptions } from "./TopBar";
import { replaceGraph, openDocument, saveDocument, canOpenPath, type DocFile } from "./fileio";
import { getRecent, addRecent, removeRecent, clearRecent, type DocumentOptions } from "./documents";
import { registerCommand, notifyCommands } from "./commands";
import { installAssistant, type InstallAssistantOptions } from "./installAssistant";
import { isLive } from "./closeGuard";
import { themes, tokens, colourAliases, type ThemeName } from "./theme";
import { useWorkspaces } from "./workspaces";
import { HintBar } from "./hints";

export interface AppProps {
  graph: Graph; registry: Registry; jobs?: Record<string, JobFn>;
  engine?: { setParam(id: string, k: string, v: unknown): void; output(id: string, port: string): unknown };
  theme?: ThemeName;
  /** Optional host layout. Receives the four main parts as ReactNodes (library, canvas, inspector, scope) and arranges them; the default is the built-in 4-panel layout. */
  layout?: ((slots: AppSlots) => ReactNode) & { headerPanel?: boolean; headerless?: boolean };
  /** Optional extra controls shown in the top bar (the host app decides what). */
  toolbarExtra?: ReactNode;
  /** Optional: items the app adds to the right-click menu (the base shows the common ones). */
  contextItems?: (target: ContextTarget, graph: Graph, selection: string[]) => ContextItem[];
  /** Optional: how the host makes a document's history (e.g. with `onStep`, so the host can keep ONE undo sequence for several documents). */
  historyFor?: (graph: Graph, owner: string) => ReturnType<typeof createHistory>;
  /** Optional: the host's one Undo/Redo (replaces this editor's own Ctrl+Z handling). */
  undoRedo?: (redo: boolean) => void;
  /** With `undoRedo` (the app keeps ONE undo sequence): whether there is anything to undo / redo, so the header's Undo / Redo dim when empty. Called on every render. */
  undoState?: () => { canUndo: boolean; canRedo: boolean };
  /** Optional: the part of the app's own data (`graph.app`, e.g. cues or scenes) that counts as "unsaved changes". Called when comparing with the last save; return something JSON-serialisable. Without it the app field is ignored by the check (as the window arrangement is). When it differs, opening another file asks first, so the app's data is not lost silently. */
  unsavedState?: () => unknown;
  /** File / Edit menu behaviour: when a document may be replaced (e.g. not while connected), the recent list, what New creates. See `DocumentOptions`. */
  documents?: DocumentOptions;
  /** The LLM panel for this app. The app (its config) gives a function that returns its tools / state summary / description; the App calls `installAssistant` with the live graph, history and registry and registers the panel. See docs/assistant-spec-v0.md. Omit = no LLM panel. */
  assistant?: (ctx: { graph(): Graph; history(): ReturnType<typeof createHistory>; registry: Registry }) => Pick<InstallAssistantOptions, "tools" | "describe" | "help" | "getDryRun" | "mode" | "standardTools" | "dailyTokens" | "id">;
  /** Optional: while this returns true the nodes, lines and parameters in the Canvas and Inspector cannot be changed (every edit, undo and redo is refused with a one-line notice). For "connected to a device: look but do not edit". */
  readOnly?: () => boolean;
  /** With `readOnly`: parameter edits this returns true for stay allowed (an On/Off switch while the rest is look-only). */
  readOnlyAllow?: (op: { type: "param"; id: string; key: string }) => boolean;
  /** Optional: per-render tweaks of the Header: `hide` item ids (e.g. "group", "ungroup" in a mode with no Canvas), and how Stop all looks (label, tooltip, red or plain). Called on every render, so it can follow the mode. */
  headerOptions?: () => HeaderOptions;
  /** Optional: a fixed one-row bar at the bottom of the window that tells what can be done now (hints set with `setHints`). `true` or its label. Omit = no bar. */
  hintBar?: boolean | { ja: string; en: string };
}
/** A plugin panel with `slot: "own"`: the host layout gives it its own area (tabs, drag, collapse like the four main parts). `node` fills the area. */
export interface OwnPanelSlot { id: string; title: string; icon?: string; minSize?: { w: number; h: number }; node: ReactNode;
  /** How many copies the layout may hold (default 1; null = any). With more than one, `nodeFor` gives each tab its own element. */
  maxInstances?: number | null; nodeFor?(tabId: string): ReactNode }
export interface AppSlots { library: ReactNode; canvas: ReactNode; inspector: ReactNode; scope: ReactNode; /** The top bar as a panel (only given to a layout that has a header panel). */ header?: ReactNode; own?: OwnPanelSlot[] }

/** Whole editor: top bar, node canvas, inspector, and the registered panels (slot "side" or "bottom": both are listed under the inspector, so a plugin panel is always reachable). */
/** True where typing goes into a text: there the keys belong to the text. A checkbox, slider or other pressable input holds no text, so ⌘Z after pressing one undoes the graph. */
export const typesText = (t: { tagName: string; type?: string; isContentEditable?: boolean } | null | undefined): boolean => !!t && (t.tagName === "TEXTAREA" || !!t.isContentEditable || (t.tagName === "INPUT" && !["checkbox", "radio", "range", "button", "submit", "reset", "color", "file"].includes(t.type ?? "text")));
export function App({ graph: rootGraph, registry, jobs = {}, engine, theme: themeProp = "dark", layout, toolbarExtra, contextItems, historyFor, undoRedo, undoState, unsavedState, documents, assistant, hintBar, readOnly, readOnlyAllow, headerOptions }: AppProps) {
  useLang(); useEffect(() => { startDomTranslation(); }, []);
  const [theme, setTheme] = useState<ThemeName>(themeProp);
  // Tell the desktop shell (if any) so the window title bar matches.
  useEffect(() => { (globalThis as unknown as { nodebaseWindow?: { setTheme(t: string): void } }).nodebaseWindow?.setTheme(theme); }, [theme]);
  const [, force] = useReducer((n: number) => n + 1, 0);
  const [selection, setSelection] = useState<Selection>(clear());
  const [mode, setMode] = useState<"sim" | "device" | "both">("sim");
  const [rev, setRev] = useState(0);
  const roOpts = useMemo(() => ({ linked: linkedParams(registry), ...(readOnly ? { readOnly, readOnlyAllow, onRefused: () => say(tr("接続中は編集できません", "Read-only while connected")) } : {}) }), []); // eslint-disable-line react-hooks/exhaustive-deps
  const rootHistory = useMemo(() => (historyFor ? historyFor(rootGraph, "main") : createHistory(rootGraph, roOpts)), [rootGraph, rev]);
  // Live engine: rebuilt when the graph structure or parameters change; ticks at 44 Hz while running.
  // Parameter edits of plain nodes do NOT rebuild the engine (that would reset time and every node's state); they just re-evaluate that node.
  const key = JSON.stringify([rev, rootGraph.nodes.map((n) => [n.id, n.type, n.type.startsWith("group:") ? n.params : null]), rootGraph.edges, rootGraph.groups]);
  const engRef = useRef<ReturnType<typeof createEngine> | null>(null);
  const [running, setRunning] = useState(true);
  const [info, setInfo] = useState<DebugInfo>({ ticks: 0, lastMs: 0, avgMs: 0, running: true, nodeCount: 0 });
  const stat = useRef({ ticks: 0, last: 0, sum: 0 });
  const [error, setError] = useState<string | null>(null);
  const [openError, setOpenError] = useState<string | null>(null);
  // Unsaved changes: the graph (without the window arrangement) is compared with how it was when last opened or saved.
  const sig = () => saveGraph({ ...graph, app: undefined } as Graph) + (unsavedState ? "\u0000" + (() => { try { return JSON.stringify(unsavedState()) ?? ""; } catch { return ""; } })() : "");
  const savedRef = useRef<string>(""); useEffect(() => { savedRef.current = sig(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const applyOpenedRef = useRef<(g: Graph) => void>(() => {});
  const [pendingOpen, setPendingOpen] = useState<Graph | null>(null); const [pendingFile, setPendingFile] = useState<DocFile | null>(null); const [pendingKind, setPendingKind] = useState<"open" | "new">("open"); const [docFile, setDocFile] = useState<DocFile | null>(null);
  const applyOpened = (g: Graph, file?: DocFile | null) => { replaceGraph(rootGraph, g); savedRef.current = sig(); setDocFile(file ?? null); if (file?.path) addRecent({ path: file.path, name: file.name }, documents?.recentKey, documents?.max); setSelection(clear()); setScope([]); setRev((n) => n + 1); window.dispatchEvent(new Event("nodebase:graph-replaced")); setOpenError(null); setPendingOpen(null); };
  applyOpenedRef.current = applyOpened;
  // File menu actions (also the header's Open / Save icons): one place, so the OS menu, the shortcuts and the icons do the same thing.
  const blocked = () => { const why = documents?.blockOpen?.(); if (why) { say(why); return true; } return false; };
  const doOpen = async (path?: string) => { if (blocked()) return; try { const r = await openDocument(path); if (r) { if (sig() !== savedRef.current) { setPendingKind("open"); setPendingFile(r.file); setPendingOpen(r.graph); } else applyOpened(r.graph, r.file); } } catch (e) { if (path) removeRecent(path, documents?.recentKey); setOpenError(String((e as Error)?.message ?? e)); } };
  const doNew = () => { if (blocked()) return; const g = documents?.newGraph ? documents.newGraph(rootGraph) : ({ ...rootGraph, nodes: [], edges: [], groups: [], assets: [], app: undefined } as Graph); if (sig() !== savedRef.current) { setPendingKind("new"); setPendingFile(null); setPendingOpen(g); } else applyOpened(g, null); };
  const doSave = (saveAs: boolean) => { void saveDocument(graph, { path: docFile?.path, saveAs }).then((f) => { if (f) { savedRef.current = sig(); setDocFile(f); if (f.path) addRecent({ path: f.path, name: f.name }, documents?.recentKey, documents?.max); say("保存しました / Saved"); } }); };
  // Close guard + autosave (desktop shell only; nothing happens in a plain browser). The shell asks before the window closes; one backup copy is written every 30 s while there are unsaved changes, removed once saved, offered at the next start.
  const sigRef = useRef(sig); sigRef.current = sig;
  const appApi = () => (globalThis as { nodebaseApp?: { onQueryClose(cb: () => { unsaved: boolean; live: boolean }): void; autosave(t: string): Promise<boolean>; readAutosave(): Promise<{ text: string; at: number } | null>; clearAutosave(): Promise<void>; askRestore(at: number): Promise<boolean> } }).nodebaseApp;
  useEffect(() => { appApi()?.onQueryClose(() => ({ unsaved: sigRef.current() !== savedRef.current, live: isLive() })); }, []);
  const lastAuto = useRef("");
  useEffect(() => {
    const a = appApi(); if (!a) return;
    const h = setInterval(() => { const cur = sigRef.current(); if (cur === savedRef.current) { if (lastAuto.current) { lastAuto.current = ""; void a.clearAutosave(); } return; } if (cur !== lastAuto.current) { lastAuto.current = cur; void a.autosave(saveGraph(rootGraph)).catch(() => { lastAuto.current = ""; }); } }, 30000);
    return () => clearInterval(h);
  }, [rootGraph]);
  useEffect(() => { const a = appApi(); if (!a) return; void (async () => { try { const r = await a.readAutosave(); if (!r) return; if (r.text === saveGraph(rootGraph)) { await a.clearAutosave(); return; } if (await a.askRestore(r.at)) { applyOpenedRef.current(loadGraph(r.text)); savedRef.current = "\u0001restored"; /* still unsaved relative to the file */ } else await a.clearAutosave(); } catch { /* keep the file; ask again next time */ } })(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useMemo(() => { try { engRef.current = createEngine(expandGroups(rootGraph), registry, { dt: 1 / 44, seed: 1 }); setError(null); } catch (e) { engRef.current = null; setTimeout(() => setError(String(e)), 0); } }, [key, registry]);
  const seenParams = useRef(new Map<string, string>());
  for (const n of rootGraph.nodes) { const j = JSON.stringify(n.params); if (seenParams.current.get(n.id) !== j) { seenParams.current.set(n.id, j); engRef.current?.touch(n.id); } }
  // Inside a group: the editor, Library, Inspector and menus work on the group's own nodes and lines (edits go straight into the group definition, with their own undo).
  const [scopeRaw, setScope] = useState<string[]>([]);
  const chain = useMemo(() => { const defs: GroupDef[] = []; let cur = rootGraph.nodes; for (const id of scopeRaw) { const inst = cur.find((n) => n.id === id); const d = inst && inst.type.startsWith(GROUP_PREFIX) ? (rootGraph.groups as GroupDef[]).find((g) => `${GROUP_PREFIX}${g.id}` === inst.type) : undefined; if (!d) break; defs.push(d); cur = d.nodes; } return defs; }, [rootGraph, rev, scopeRaw, rootGraph.nodes.length, rootGraph.groups.length]);
  const scope = scopeRaw.slice(0, chain.length);
  const graph = useMemo(() => { const d = chain[chain.length - 1]; if (!d) return rootGraph; const g = { ...rootGraph } as Graph; Object.defineProperty(g, "nodes", { get: () => d.nodes, set: (v) => { d.nodes = v; }, enumerable: true, configurable: true }); Object.defineProperty(g, "edges", { get: () => d.edges, set: (v) => { d.edges = v; }, enumerable: true, configurable: true }); return g; }, [rootGraph, chain]);
  const scopedHistory = useMemo(() => (graph === rootGraph ? undefined : createHistory(graph, roOpts)), [graph, rootGraph]);
  const history = scopedHistory ?? rootHistory;
  const groupMap = useMemo(() => expandGroupsEx(rootGraph).outputs, [key]);
  /** Output of a node as seen by the engine (a group instance's output lives on an inner node). */
  const outOf = (id: string, port: string) => { if (scope.length) return engRef.current?.output(`${scope.join("/")}/${id}`, port); /* inside a group: the engine knows the inner node as "group/inner" */ const m = groupMap.get(id)?.[port]; return engRef.current?.output(m ? m[0] : id, m ? m[1] : port); };
  /** The first sample of a new recording is taken at selection time, so the Timeline (channel count, pages, heat map) is right in the same frame instead of after the next tick. */
  const seed = (id: string | undefined, port: string | undefined): number[][] => { if (!id || !port) return []; const v = outOf(id, port); return v instanceof Float32Array ? [Array.from(v.slice(0, SCOPE_MAX_CH))] : typeof v === "number" ? [[v]] : []; };
  const scopeRef = useRef<{ id?: string; port?: string; buf: number[][] }>({ buf: [] });
  // Recordings are kept per node for the last few selected nodes (they keep recording while not selected), so re-selecting a node shows what happened meanwhile.
  const keepRef = useRef(new Map<string, { id: string; port: string; buf: number[][] }>());
  // Wide signals (more channels than lines can show) keep whole rows for the heat map: last ~15 s, up to 4096 channels.
  const wideRef = useRef<{ key: string; rows: Float32Array[] }>({ key: "", rows: [] });
  const scopesRef = useRef(new Map<string, { port?: string; buf: number[][] }>()); // one buffer per selected node (several selected: one Timeline row each)
  // Parameters drawn on the Timeline ("node-id\tparam"): a view setting. Their values over time are kept here, one buffer each.
  const [plotted, setPlotted] = useState<string[]>([]);
  const plotRef = useRef(new Map<string, number[]>());
  const togglePlot = (id: string, name: string) => { const k = `${id}\t${name}`; plotRef.current.delete(k); setPlotted((l) => (l.includes(k) ? l.filter((x) => x !== k) : [...l, k])); };
  const extraFor = (id: string): ScopeExtra[] => plotted.filter((k) => k.startsWith(`${id}\t`)).map((k) => ({ key: `p:${k}`, label: k.split("\t")[1], values: plotRef.current.get(k) ?? [], unit: registry.nodeTypes.get(graph.nodes.find((n) => n.id === id)?.type ?? "")?.params.find((d) => d.name === k.split("\t")[1])?.unit }));
  const ioErr = useRef(new Set<string>()); // report each failing adapter once, not 44 times a second
  const tickOnce = () => { const e = engRef.current; if (!e) return; const t0 = performance.now(); e.tick(); const ms = performance.now() - t0; host.emit({ type: "tick", time: e.time }); runIOTick(registry.ios.values(), e, (globalThis as { nodebaseIO?: { send(id: string, p: unknown): void } }).nodebaseIO?.send, (id, err) => { if (!ioErr.current.has(id)) { ioErr.current.add(id); say(`IO ${id}: ${String(err)}`); } }); const s = stat.current; s.ticks++; s.last = ms; s.sum += ms;
    for (const k of plotted) { const [pid, pn] = k.split("\t"); const pv = graph.nodes.find((n) => n.id === pid)?.params[pn]; const b = plotRef.current.get(k) ?? []; b.push(typeof pv === "number" ? pv : typeof pv === "boolean" ? (pv ? 1 : 0) : 0); if (b.length > SCOPE_LEN) b.shift(); plotRef.current.set(k, b); }
    { const sc = scopeRef.current; const w = wideRef.current; const wk = `${sc.id}\t${sc.port}`; if (w.key !== wk) { w.key = wk; w.rows = []; } if (sc.id && sc.port) { const v = outOf(sc.id, sc.port); if (v instanceof Float32Array && v.length > SCOPE_MAX_CH) { w.rows.push(v.slice(0, 4096)); if (w.rows.length > 660) w.rows.shift(); } else if (w.rows.length) w.rows = []; } }
    for (const e2 of keepRef.current.values()) { const v = outOf(e2.id, e2.port); e2.buf.push(v instanceof Float32Array ? Array.from(v.slice(0, SCOPE_MAX_CH)) : typeof v === "number" ? [v] : [0]); if (e2.buf.length > SCOPE_LEN) e2.buf.shift(); }
    for (const [id, s2] of scopesRef.current) if (s2.port) { const v = outOf(id, s2.port); s2.buf.push(v instanceof Float32Array ? Array.from(v.slice(0, SCOPE_MAX_CH)) : typeof v === "number" ? [v] : [0]); if (s2.buf.length > SCOPE_LEN) s2.buf.shift(); } };
  useEffect(() => { if (!running) return; const h = setInterval(tickOnce, 1000 / 44); return () => clearInterval(h); }, [running, key, plotted]);
  useEffect(() => { const h = setInterval(() => { const s = stat.current; setInfo({ ticks: s.ticks, lastMs: s.last, avgMs: s.ticks ? s.sum / s.ticks : 0, running, nodeCount: rootGraph.nodes.length }); }, 100); return () => clearInterval(h); }, [running, rootGraph]);
  const selId = [...selection][0];
  const selNode = graph.nodes.find((n) => n.id === selId);
  const selOut = selNode ? (registry.nodeTypes.get(selNode.type)?.outputs(selNode.params)[0]?.name ?? groupPorts(graph, selNode.type)?.outputs[0]) : undefined;
  for (const [k, e2] of [...keepRef.current]) if (!graph.nodes.some((n) => n.id === e2.id)) keepRef.current.delete(k);
  if (selId && selOut) { const k = `${selId}\t${selOut}`; let e2 = keepRef.current.get(k); if (!e2) e2 = { id: selId, port: selOut, buf: seed(selId, selOut) }; keepRef.current.delete(k); keepRef.current.set(k, e2); while (keepRef.current.size > 4) keepRef.current.delete(keepRef.current.keys().next().value as string); scopeRef.current = { id: selId, port: selOut, buf: e2.buf }; }
  else if (scopeRef.current.id !== selId || scopeRef.current.port !== selOut) scopeRef.current = { id: selId, port: selOut, buf: seed(selId, selOut) };
  { const wk = `${selId}\t${selOut}`; if (selId && selOut && wideRef.current.key !== wk) { wideRef.current.key = wk; const v = outOf(selId, selOut); wideRef.current.rows = v instanceof Float32Array && v.length > SCOPE_MAX_CH ? [v.slice(0, 4096)] : []; } }
  const firstOut = (n: { type: string; params: Record<string, unknown> }) => registry.nodeTypes.get(n.type)?.outputs(n.params)[0]?.name ?? groupPorts(graph, n.type)?.outputs[0];
  const multiNodes = [...selection].map((id) => graph.nodes.find((n) => n.id === id)).filter((n): n is NonNullable<typeof n> => !!n);
  const rowNodes = multiNodes.length > 1 ? multiNodes.slice(0, SCOPE_MAX_ROWS) : [];
  for (const id of [...scopesRef.current.keys()]) if (!rowNodes.some((n) => n.id === id)) scopesRef.current.delete(id);
  for (const n of rowNodes) { const port = firstOut(n); const cur = scopesRef.current.get(n.id); if (!cur || cur.port !== port) scopesRef.current.set(n.id, { port, buf: seed(n.id, port) }); }
  const [log, setLog] = useState<HostEvent[]>([]);
  // Panels can select nodes (e.g. a click on a bone in a 3D view) and hear about selection changes.
  const selRef = useRef(selection); selRef.current = selection;
  // A value changed through the host (api.send setParam: a panel slider, a field) goes into the undo history, a drag of one value being ONE step; not while read-only, and not when the sender says `record: false`.
  const historyRef = useRef(history); historyRef.current = history; const roRef = useRef(readOnly); roRef.current = readOnly;
  const host = useMemo(() => { const base = engine ?? { setParam: (id: string, k: string, v: unknown) => { const n = rootGraph.nodes.find((x) => x.id === id); if (n) n.params[k] = v; force(); }, output: (id: string, port: string) => engRef.current?.output(id, port) };
    const withHistory = { ...base, setParam: (id: string, k: string, v: unknown, o?: { record?: boolean }) => { if (o?.record !== false && !roRef.current?.() && JSON.stringify(rootGraph.nodes.find((x) => x.id === id)?.params[k]) !== JSON.stringify(v)) historyRef.current.setParam(id, k, v); base.setParam(id, k, v); const n = rootGraph.nodes.find((x) => x.id === id); const extra = n ? linkedParams(registry)(n, k, v) : undefined; if (extra) for (const [k2, v2] of Object.entries(extra)) base.setParam(id, k2, v2); } };
    return createHost(rootGraph, withHistory, jobs, {
      select: (ids, o) => { const ok = ids.filter((id) => rootGraph.nodes.some((n) => n.id === id)); setSelection(new Set(ok) as Selection); if (o?.reveal && ok.length) window.dispatchEvent(new CustomEvent("nodebase:reveal", { detail: ok })); },
      get: () => [...selRef.current],
    }); }, [rootGraph, engine, jobs]);
  useEffect(() => { host.emit({ type: "selection", nodes: [...selection] }); }, [host, selection]);
  useEffect(() => host.api.on((e) => setLog((l) => [...l.slice(-99), e])), [host]);
  useEffect(() => host.api.on((e: HostEvent) => { if (e.type === "mode") setMode(e.mode); }), [host]);
  // Outputs go quiet on Stop all, a mode change, "output OFF" (stopOutputs), and when the window closes: every adapter's onStop runs (a device keeps its last value otherwise).
  const ioSend = () => (globalThis as { nodebaseIO?: { send(id: string, p: unknown): void } }).nodebaseIO?.send;
  const ioStopErr = (id: string, err: unknown) => say(`IO ${id} (stop): ${String(err)}`);
  useEffect(() => host.api.on((e: HostEvent) => { if (e.type === "stop") runIOStop(registry.ios.values(), e.reason, ioSend(), ioStopErr); }), [host, registry]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const f = () => { runIOStop(registry.ios.values(), "close", ioSend(), ioStopErr); }; window.addEventListener("pagehide", f); return () => window.removeEventListener("pagehide", f); }, [registry]); // eslint-disable-line react-hooks/exhaustive-deps
  const resetRecordings = () => { keepRef.current.clear(); scopesRef.current.clear(); scopeRef.current = { buf: [] }; wideRef.current = { key: "", rows: [] }; plotRef.current.clear(); };
  const enterGroup = (id: string) => { resetRecordings(); setScope([...scope, id]); setSelection(clear()); window.dispatchEvent(new Event("nodebase:fit-view")); };
  const goScope = (n: number) => { resetRecordings(); setScope(scope.slice(0, n)); setSelection(clear()); window.dispatchEvent(new Event("nodebase:fit-view")); };
  const doGroup = (list?: string[]) => { const ids = list ?? [...selection]; if (ids.length === 0) return; const t = Date.now().toString(36); const inst = history.groupNodes(ids, `g${t}`, `grp${t}`); if (inst) setSelection(new Set([inst]) as typeof selection); force(); };
  const doUngroup = (list?: string[]) => { const ids = (list ?? [...selection]).filter((id) => graph.nodes.find((n) => n.id === id)?.type.startsWith(GROUP_PREFIX)); if (!ids.length) return; const out: string[] = []; history.batch("ungroup", () => { for (const id of ids) out.push(...(history.ungroupNode(id) ?? [])); }); setSelection(new Set(out) as typeof selection); force(); };
  const canUngroup = [...selection].some((id) => graph.nodes.find((n) => n.id === id)?.type.startsWith(GROUP_PREFIX));
  const [notice, setNotice] = useState<string | null>(null); const noticeT = useRef<number | undefined>(undefined);
  const say = (t: string) => { setNotice(t); window.clearTimeout(noticeT.current); noticeT.current = window.setTimeout(() => setNotice(null), 3500); };
  const doUndo = (redo: boolean) => { if (undoRedo && !scopedHistory) undoRedo(redo); else if (redo) history.redo(); else history.undo(); host.emit({ type: "graphChanged" }); force(); };
  // File / Edit commands (OS menu, same functions as the header icons). They read the latest closures through a ref, so they are registered once per recent-list change.
  const acts = useRef({ doNew, doOpen, doSave, doUndo, doGroup, doUngroup, can: false, canUn: false }); acts.current = { doNew, doOpen, doSave, doUndo, doGroup, doUngroup, can: selection.size > 0, canUn: canUngroup };
  useEffect(() => { notifyCommands(); }, [selection.size > 0, canUngroup]); // Group / Ungroup are greyed in the OS menu while they cannot run
  const [recent, setRecent] = useState(() => getRecent(documents?.recentKey)); useEffect(() => { const f = () => setRecent(getRecent(documents?.recentKey)); window.addEventListener("nodebase:recent", f); return () => window.removeEventListener("nodebase:recent", f); }, [documents?.recentKey]);
  const lang = useLang(); const sig2 = JSON.stringify(recent);
  useEffect(() => {
    const off: (() => void)[] = []; const typing = () => { const t = document.activeElement as HTMLElement | null; return typesText(t); };
    off.push(registerCommand({ id: "doc.new", menu: "File", group: 0, ja: "新規", en: "New", accelerator: "CmdOrCtrl+N", run: () => acts.current.doNew() }));
    off.push(registerCommand({ id: "doc.open", menu: "File", group: 0, ja: "開く…", en: "Open…", accelerator: "CmdOrCtrl+O", run: () => void acts.current.doOpen() }));
    if (canOpenPath()) {
      const sm = tr("最近開いたファイル", "Open Recent");
      recent.forEach((r, i) => off.push(registerCommand({ id: `doc.recent.${i}`, menu: "File", group: 0, submenu: sm, ja: r.name, en: r.name, run: () => { void acts.current.doOpen(r.path).then(() => undefined); } })));
      off.push(registerCommand({ id: "doc.recent.clear", menu: "File", group: 1, submenu: sm, ja: "メニューを消去", en: "Clear Menu", enabled: () => getRecent(documents?.recentKey).length > 0, run: () => clearRecent(documents?.recentKey) }));
    }
    off.push(registerCommand({ id: "doc.save", menu: "File", group: 1, ja: "保存", en: "Save", accelerator: "CmdOrCtrl+S", run: () => acts.current.doSave(false) }));
    off.push(registerCommand({ id: "doc.saveAs", menu: "File", group: 1, ja: "名前を付けて保存…", en: "Save As…", accelerator: "Shift+CmdOrCtrl+S", run: () => acts.current.doSave(true) }));
    // Edit: the focused text field keeps its own undo; otherwise the app's one undo sequence.
    off.push(registerCommand({ id: "edit.undo", menu: "Edit", group: 0, ja: "取り消し", en: "Undo", accelerator: "CmdOrCtrl+Z", run: () => { if (typing()) document.execCommand("undo"); else acts.current.doUndo(false); } }));
    off.push(registerCommand({ id: "edit.redo", menu: "Edit", group: 0, ja: "やり直し", en: "Redo", accelerator: "Shift+CmdOrCtrl+Z", run: () => { if (typing()) document.execCommand("redo"); else acts.current.doUndo(true); } }));
    off.push(registerCommand({ id: "edit.group", menu: "Edit", group: 1, ja: "グループにする", en: "Group", accelerator: "CmdOrCtrl+G", enabled: () => acts.current.can, run: () => acts.current.doGroup() }));
    off.push(registerCommand({ id: "edit.ungroup", menu: "Edit", group: 1, ja: "グループを解除", en: "Ungroup", accelerator: "Shift+CmdOrCtrl+G", enabled: () => acts.current.canUn, run: () => acts.current.doUngroup() }));
    return () => off.forEach((f) => f());
  }, [sig2, lang, documents?.recentKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // The LLM panel: built once from the app's description, reading the live graph and history through refs; registered like any panel.
  const graphRef = useRef(graph); graphRef.current = graph; const histRef2 = useRef(history); histRef2.current = history;
  useMemo(() => { if (!assistant) return; const a = assistant({ graph: () => graphRef.current, history: () => histRef2.current, registry }); const { panel } = installAssistant({ graph: () => graphRef.current, history: () => histRef2.current, registry, ...a, getDryRun: a.getDryRun ?? (() => true) }); registry.panels.set(panel.id, panel); }, [registry]); // eslint-disable-line react-hooks/exhaustive-deps
  const [guide, setGuide] = useState(() => { try { return localStorage.getItem("nodebase-guide-done") !== "1"; } catch { return true; } });
  const closeGuide = () => { setGuide(false); try { localStorage.setItem("nodebase-guide-done", "1"); } catch { /* private mode */ } };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null; if (typesText(t) || (t?.tagName === "INPUT" && !((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z"))) return; // typing must not delete nodes or undo the graph
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") { e.preventDefault(); doUndo(e.shiftKey); }
      if (!e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "m" && selection.size) { const ids = [...selection]; const mute = !ids.every((id) => graph.nodes.find((n) => n.id === id)?.params["$mute"] === true); history.batch("mute", () => { for (const id of ids) history.setParam(id, "$mute", mute ? true : false); }); force(); say(mute ? "ミュートしました（M で戻す） / Muted (M to undo)" : "ミュートを解除しました / Unmuted"); }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "c" && selection.size) { e.preventDefault(); copySelection(graph, selection); say("コピーしました / Copied"); }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "v") { e.preventDefault(); const ids = pasteClip(graph, history); if (ids.length) { setSelection(new Set(ids) as typeof selection); force(); } }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "d" && selection.size) { e.preventDefault(); const ids = duplicateSelection(graph, history, selection); if (ids.length) { setSelection(new Set(ids) as typeof selection); force(); } }
      if (e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey && e.key.toLowerCase() === "m") { setViewPrefs({ minimap: !getViewPrefs().minimap }); return; }
      if (e.key === "Home" || ((e.metaKey || e.ctrlKey) && e.key === "0")) { e.preventDefault(); window.dispatchEvent(new Event("nodebase:fit-all")); }
      if (e.key === "." && !e.metaKey && !e.ctrlKey) { window.dispatchEvent(new Event("nodebase:fit-selection")); }
      if ((e.metaKey || e.ctrlKey) && e.key === "1") { e.preventDefault(); window.dispatchEvent(new Event("nodebase:zoom-100")); }
      if (e.altKey && !e.metaKey && !e.ctrlKey && e.key.toLowerCase() === "a") { e.preventDefault(); setSelection(clear()); }
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === "i") { e.preventDefault(); setSelection(new Set(graph.nodes.filter((n) => !selection.has(n.id)).map((n) => n.id)) as typeof selection); }
      if (!e.metaKey && !e.ctrlKey && !e.altKey && e.key.toLowerCase() === "l" && selection.size) { // widen the selection to what is connected after (L) / before (Shift+L)
        const next = new Set(selection); for (const ed of graph.edges) { if (!e.shiftKey && selection.has(ed.from[0])) next.add(ed.to[0]); if (e.shiftKey && selection.has(ed.to[0])) next.add(ed.from[0]); } setSelection(next as typeof selection); }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "a") { e.preventDefault(); setSelection(new Set(graph.nodes.map((n) => n.id)) as typeof selection); }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "g" && selection.size > 0) { e.preventDefault(); if (e.shiftKey) doUngroup(); else doGroup(); }
      if (e.key === "Delete" || e.key === "Backspace") { history.batch("delete", () => { for (const id of selection) history.removeNode(id); }); setSelection(clear()); force(); }
    };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [history, selection, graph]);
  const [ctx, setCtx] = useState<{ items: ContextItem[]; screen: { x: number; y: number }; onType?(ch: string): void } | null>(null);
  const openContext = (t: ContextTarget, world: { x: number; y: number }, screen: { x: number; y: number }) => {
    const ids = t.kind === "node" ? (selection.has(t.id!) ? [...selection] : [t.id!]) : [...selection];
    if (t.kind === "node" && !selection.has(t.id!)) setSelection(new Set([t.id!]) as typeof selection);
    const alignItems = (list: string[]): ContextItem[] => {
      const ns = list.map((id) => graph.nodes.find((n) => n.id === id)).filter((n): n is NonNullable<typeof n> => !!n);
      const apply = (label: string, f: (sorted: typeof ns) => void) => () => { history.batch(label, () => f(ns)); force(); };
      const spread = (axis: 0 | 1) => apply("distribute", (a) => { const o = [...a].sort((p, q) => p.pos[axis] - q.pos[axis]); const lo = o[0].pos[axis], hi = o[o.length - 1].pos[axis]; o.forEach((n, i) => { const v = Math.round(lo + ((hi - lo) * i) / (o.length - 1)); history.moveNode(n.id, axis === 0 ? [v, n.pos[1]] : [n.pos[0], v]); }); });
      return [
        { id: "align-left", label: "左に揃える / Align left", sep: true, run: apply("align", (a) => { const x = Math.min(...a.map((n) => n.pos[0])); a.forEach((n) => history.moveNode(n.id, [x, n.pos[1]])); }) },
        { id: "align-top", label: "上に揃える / Align top", run: apply("align", (a) => { const y = Math.min(...a.map((n) => n.pos[1])); a.forEach((n) => history.moveNode(n.id, [n.pos[0], y])); }) },
        { id: "dist-h", label: "横に等間隔 / Distribute horizontally", disabled: list.length < 3, reason: "3 つ以上選んでください / select 3 or more", run: spread(0) },
        { id: "dist-v", label: "縦に等間隔 / Distribute vertically", disabled: list.length < 3, reason: "3 つ以上選んでください / select 3 or more", run: spread(1) },
      ];
    };
    const items: ContextItem[] = [];
    if (t.kind === "node") {
      const muted = ids.every((id) => graph.nodes.find((n) => n.id === id)?.params["$mute"] === true);
      const doDel = () => { history.batch("delete", () => { for (const id of ids) history.removeNode(id); }); setSelection(clear()); force(); };
      items.push(
        { id: "copy", label: "コピー / Copy", run: () => { copySelection(graph, new Set(ids) as typeof selection); say("コピーしました / Copied"); } },
        { id: "duplicate", label: "複製 / Duplicate", run: () => { const n = duplicateSelection(graph, history, new Set(ids) as typeof selection); if (n.length) { setSelection(new Set(n) as typeof selection); force(); } } },
        { id: "mute", label: muted ? "ミュートを解除 / Unmute" : "ミュート / Mute", run: () => { history.batch("mute", () => { for (const id of ids) history.setParam(id, "$mute", !muted); }); force(); } },
        { id: "group", label: "グループにする / Group", run: () => doGroup(ids) },
        ...(ids.length > 1 ? alignItems(ids) : []),
        ...(ids.some((id) => graph.nodes.find((n) => n.id === id)?.type.startsWith(GROUP_PREFIX)) ? [{ id: "ungroup", label: "グループを解除 / Ungroup", run: () => doUngroup(ids) }] : []),
        { id: "delete", label: "削除 / Delete", danger: true, sep: true, run: doDel },
      );
    } else if (t.kind === "edge") {
      const e = graph.edges.find((x) => `${x.from[0]}:${x.from[1]}->${x.to[0]}:${x.to[1]}` === t.id);
      items.push({ id: "cut", label: "線を切る / Cut the line", danger: true, disabled: !e, reason: "線が見つかりません / not found", run: () => { if (e) { history.disconnect(e); force(); } } });
    } else {
      items.push(
        { id: "add", label: "ノードを追加… / Add node…", run: () => setAddAt({ world, screen: { x: screen.x - (boxEl?.getBoundingClientRect().left ?? 0), y: screen.y - (boxEl?.getBoundingClientRect().top ?? 0) } }) },
        { id: "autolayout", label: "自動整理 / Auto layout", run: () => window.dispatchEvent(new Event("nodebase:auto-layout")) },
        { id: "paste", label: "貼り付け / Paste", run: () => { const n = pasteClip(graph, history); if (n.length) { setSelection(new Set(n) as typeof selection); force(); } } },
        { id: "selectall", label: "すべて選択 / Select all", run: () => setSelection(new Set(graph.nodes.map((n) => n.id)) as typeof selection) },
      );
    }
    for (const it of contextItems?.(t, graph, ids) ?? []) items.push(it);
    // on empty canvas: typing a letter goes straight to the node search (Blender / TouchDesigner style)
    const rel = { x: screen.x - (boxEl?.getBoundingClientRect().left ?? 0), y: screen.y - (boxEl?.getBoundingClientRect().top ?? 0) };
    setCtx({ items, screen, onType: t.kind === "pane" ? (ch) => { setCtx(null); setAddAt({ world, screen: rel, query: ch }); } : undefined });
  };
  const [placing, setPlacing] = useState<Placing | null>(null);
  const [addAt, setAddAt] = useState<{ world: { x: number; y: number }; screen: { x: number; y: number }; from?: AddFrom; query?: string } | null>(null);
  const [boxEl, setBoxEl] = useState<HTMLDivElement | null>(null); const [size, setSize] = useState({ w: 0, h: 0 }); // unknown until measured, so the initial fit uses the real size
  // inner size: the card has a border, so getBoundingClientRect would clip two border widths of the canvas
  useEffect(() => { if (!boxEl) return; const ro = new ResizeObserver(() => setSize({ w: boxEl.clientWidth, h: boxEl.clientHeight })); ro.observe(boxEl); return () => ro.disconnect(); }, [boxEl]);
  // Registered side panels mount when their container appears (a host layout may create containers later) and are disposed with the host.
  const mounted = useRef(new Map<string, { el: HTMLElement; dispose(): void }>());
  const attachSide = (id: string, el: HTMLElement | null) => {
    if (!el) return; const cur = mounted.current.get(id); if (cur?.el === el) return;
    cur?.dispose(); const p = registry.panels.get(id); if (p) mounted.current.set(id, { el, dispose: p.mount(el, host.api) });
  };
  // A panel that may appear more than once: one mount per layout tab, each with its own PanelInstance (state kept per tab in localStorage).
  const attachOwn = (id: string, tabId: string, el: HTMLElement | null) => {
    const key = `${id}#${tabId}`, cur = mounted.current.get(key);
    // React calls a new ref function with null and then the same element on every render: dispose only once the element has really left the page.
    if (!el) { if (cur) queueMicrotask(() => { const m = mounted.current.get(key); if (m === cur && !m.el.isConnected) { m.dispose(); mounted.current.delete(key); } }); return; }
    if (cur?.el === el) return;
    cur?.dispose(); const p = registry.panels.get(id); if (!p) return;
    const sk = `nodebase.panel.${tabId}`; let state: Record<string, unknown> = {}; try { state = JSON.parse(localStorage.getItem(sk) ?? "{}"); } catch { /* fresh */ }
    const inst = { graphId: "main", tabId, state, setState(patch: Record<string, unknown>) { Object.assign(inst.state, patch); try { localStorage.setItem(sk, JSON.stringify(inst.state)); } catch { /* not kept */ } } };
    mounted.current.set(key, { el, dispose: p.mount(el, host.api, inst) });
  };
  useEffect(() => () => { mounted.current.forEach((m) => m.dispose()); mounted.current.clear(); }, [registry, host]);
  const panels = [...registry.panels.values()];
  const wsNow = useWorkspaces(); const wsAccent = wsNow.list.find((d) => d.id === wsNow.active)?.accent;
  const style = Object.entries({ ...tokens, ...colourAliases, ...themes[theme], ...(wsAccent ? { "--uw-accent": wsAccent, "--nb-seg-accent": wsAccent, "--nb-seg-mix": "34%" } : {}) }).reduce((a, [k, v]) => ({ ...a, [k]: v }), {} as Record<string, string>);
  // Right column tabs: Inspector (selected node) / Debug (state and outputs) / one tab per plugin panel (Training, Bench, Self-test, ...). The choice is remembered.
  const sidePanels = panels.filter((p) => p.slot === "side" || p.slot === "bottom" || (p.slot === "own" && !layout));
  const ownPanels = layout ? panels.filter((p) => p.slot === "own") : [];
  const shortTitle = (t: string) => { const [ja, en] = t.split(" / "); return en ? tr(ja, en) : t; };
  // three tabs, not six: Inspector, Help, and "Tools" (Debug + the plugins' side panels, chosen from a list inside the Tools pane)
  const toolList = [{ id: "debug", label: "Debug" }, ...sidePanels.map((p) => ({ id: `panel:${p.id}`, label: shortTitle(p.title) }))];
  const sideTabs = [{ id: "inspector", label: "Inspector" }, { id: "help", label: "Help" }, { id: "tools", label: "Tools" }];
  const [sideTabRaw, setSideTabRaw] = useState<string>(() => { try { return localStorage.getItem("nodebase-side-tab") ?? "inspector"; } catch { return "inspector"; } });
  const sideTool = toolList.some((t) => t.id === sideTabRaw) ? sideTabRaw : (() => { try { const v = localStorage.getItem("nodebase-side-tool"); return toolList.some((t) => t.id === v) ? v! : "debug"; } catch { return "debug"; } })();
  const sideTab = toolList.some((t) => t.id === sideTabRaw) || sideTabRaw === "tools" ? "tools" : sideTabs.some((t) => t.id === sideTabRaw) ? sideTabRaw : "inspector";
  const toolShown = sideTab === "tools" ? sideTool : "";
  const chooseSideTab = (id: string) => { const real = id === "tools" ? sideTool : id; setSideTabRaw(real); try { localStorage.setItem("nodebase-side-tab", real); if (toolList.some((t) => t.id === real)) localStorage.setItem("nodebase-side-tool", real); } catch { /* private mode */ } };
  const card = { background: "var(--nb-panel)", borderRadius: 12, border: "var(--nb-border-w) solid var(--nb-line)", overflow: "hidden", minHeight: 0 } as React.CSSProperties;
  const sec = (t: string) => <div style={{ padding: "var(--nb-space-2) var(--nb-space-3)", fontWeight: 700, borderTop: "var(--nb-border-w) solid var(--nb-line)" }}>{t}</div>;
  const slots: AppSlots = {
    library: <Library graph={graph} registry={registry} history={history} onChange={force} selection={selection} onSelect={(ids) => setSelection(new Set(ids) as typeof selection)} onNotice={say} />,
    canvas: <div ref={setBoxEl} style={{ position: "absolute", inset: 0 }}>
      {scope.length > 0 && <div data-testid="breadcrumb" style={{ position: "absolute", left: "var(--nb-space-3)", top: "var(--nb-space-3)", zIndex: 5, display: "flex", alignItems: "center", gap: "var(--nb-space-1)", height: "var(--nb-ctl-h)", padding: "0 var(--nb-space-2)", background: "var(--nb-panel)", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: "var(--nb-radius-lg)", fontSize: "var(--nb-font-body)", whiteSpace: "nowrap" }}>
        {["Main", ...scope].map((name, i, all) => <span key={i} style={{ display: "inline-flex", alignItems: "center", gap: "var(--nb-space-1)" }}>{i > 0 && <span aria-hidden style={{ color: "var(--nb-muted)" }}>›</span>}
          {i === all.length - 1 ? <b data-testid="breadcrumb-current">{name}</b> : <span role="button" tabIndex={0} data-testid="breadcrumb-up" onClick={() => goScope(i)} onKeyDown={(e) => { if (e.key === "Enter") goScope(i); }} style={{ cursor: "pointer", color: "var(--nb-accent)" }}>{name}</span>}</span>)}</div>}
      <NodeEditor onDropPatch={(json, at) => { try { const ids = insertExample(graph, history, JSON.parse(json) as HelpExample, at); setSelection(new Set(ids) as typeof selection); force(); } catch { say("パッチを読めませんでした / Could not read the patch"); } }} onEnterGroup={enterGroup} colorMode={theme} graph={graph} registry={registry} history={history} selection={selection} onSelection={setSelection} onChange={force} width={size.w} height={size.h} onNotice={say} onAddRequest={(world, screen, from) => setAddAt({ world, screen, from })} onPlaceStart={setPlacing} placing={placing} onPlaceCancel={() => setPlacing(null)} onPlaceAt={(type, pos, opts) => { placeNode(graph, registry, history, type, pos, opts); setPlacing(null); force(); }} onContextRequest={openContext} showControls={!layout} />
      {notice && <div role="status" data-testid="notice" style={{ position: "absolute", left: "50%", transform: "translateX(-50%)", bottom: 16, padding: "var(--nb-space-2) var(--nb-space-3)", background: "var(--nb-panel)", color: "var(--nb-fg)", border: "var(--nb-border-w) solid var(--nb-accent)", borderRadius: 8, zIndex: 7, fontSize: "var(--nb-font-body)" }}>{notice}</div>}
      {guide && <div role="note" data-testid="start-guide" style={{ position: "absolute", left: 12, bottom: 12, maxWidth: 320, padding: "var(--nb-space-3) var(--nb-space-3)", background: "var(--nb-panel)", color: "var(--nb-fg)", border: "var(--nb-border-w) solid var(--nb-accent)", borderRadius: 8, zIndex: 6, fontSize: "var(--nb-font-body)", lineHeight: 1.5 }}>
        <b>ここから始める / Getting started</b>
        <ul style={{ margin: "var(--nb-space-2) 0", paddingLeft: 18 }}><li>左の一覧からノードをドラッグ（またはクリック）で追加 / drag a node from the list</li><li>空きをダブルクリックで検索して追加 / double-click empty space</li><li>丸から丸へドラッグで線をつなぐ / drag from dot to dot</li><li>選んで M でミュート（ノードを素通しにする） / M mutes</li><li>選んで Delete で削除、↶ で元に戻す / Delete removes, ↶ undoes</li></ul>
        <button onClick={closeGuide} style={{ padding: "var(--nb-space-1) var(--nb-space-3)", color: "var(--nb-fg)", background: "transparent", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: 6, cursor: "pointer" }}>閉じる / Close</button></div>}
      {ctx && <ContextMenu items={ctx.items} screen={ctx.screen} onType={ctx.onType} onClose={() => setCtx(null)} />}
      {addAt && <AddNodeMenu graph={graph} registry={registry} history={history} at={addAt.world} screen={addAt.screen} from={addAt.from} initialQuery={addAt.query} onPlace={setPlacing} onClose={() => setAddAt(null)} onChange={force} />}
    </div>,
    inspector: <div data-testid="inspector-column">
      <div role="tablist" aria-label={tr("右の欄", "Side panel")} style={{ position: "sticky", top: 0, zIndex: 2, background: "var(--nb-panel)", display: "flex", flexWrap: "wrap", gap: "0 var(--nb-space-1)", padding: "var(--nb-space-2) var(--nb-space-2) 0", borderBottom: "var(--nb-border-w) solid var(--nb-line)" }}>
        {sideTabs.map((t) => <button key={t.id} role="tab" aria-selected={sideTab === t.id} data-testid={`side-tab-${t.id.replace("panel:", "panel-")}`} onClick={() => chooseSideTab(t.id)} style={{ boxSizing: "border-box", height: "var(--nb-ctl-h)", padding: "0 var(--nb-space-2)", flex: "0 0 auto", border: "none", borderBottom: `calc(var(--nb-border-w) * 2) solid ${sideTab === t.id ? "var(--nb-accent)" : "transparent"}`, background: "transparent", color: sideTab === t.id ? "var(--nb-fg)" : "var(--nb-muted)", fontWeight: sideTab === t.id ? 700 : 400, cursor: "pointer", fontSize: "var(--nb-font-3)" }}>{t.label}</button>)}
      </div>
      {/* every pane stays mounted (state and plugin panels survive a tab switch); only the chosen one is shown */}
      <div role="tabpanel" style={{ display: sideTab === "inspector" ? "block" : "none" }}>
        <Inspector onSelect={(ids) => setSelection(new Set(ids) as typeof selection)} getTime={() => engRef.current?.time ?? 0} graph={graph} registry={registry} history={history} selectedId={selId} selectedIds={[...selection]} plotted={plotted} onTogglePlot={togglePlot} onChange={force} />
      </div>
      <div role="tabpanel" style={{ display: sideTab === "help" ? "block" : "none" }}>
        {sideTab === "help" && (selNode && registry.nodeTypes.get(selNode.type)?.help
          ? <HelpSection type={selNode.type} graph={graph} registry={registry} history={history} onChange={force} onSelect={(ids) => setSelection(new Set(ids) as typeof selection)} />
          : <div data-testid="help-empty" style={{ padding: "var(--nb-space-3)", color: "var(--nb-muted)" }}>{selNode ? tr("このノードにはまだ説明がありません", "No help for this node yet") : tr("ノードを選ぶと、説明と使用例が出ます", "Select a node to see its help and examples")}</div>)}
        {sideTab === "help" && <Shortcuts />}
      </div>
      {sideTab === "tools" && <div data-testid="side-tool-row" style={{ padding: "var(--nb-space-2) var(--nb-space-2) 0" }}><select data-testid="side-tool-select" aria-label={tr("ツール", "Tool")} value={sideTool} onChange={(e) => chooseSideTab(e.target.value)} style={{ boxSizing: "border-box", height: "var(--nb-ctl-h)", width: "100%", color: "var(--nb-fg)", background: "var(--nb-panel)", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: "var(--nb-radius-sm)" }}>{toolList.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</select></div>}
      <div role="tabpanel" style={{ display: toolShown === "debug" ? "block" : "none" }}>
        {error && <div data-testid="engine-error" style={{ color: "var(--nb-warn)", padding: 8 }}>{error}</div>}
        <DebugPanel graph={graph} registry={registry} output={outOf} info={info} log={log} errors={engRef.current?.errors()} />
      </div>
      {sidePanels.map((p) => <div key={p.id} role="tabpanel" style={{ display: toolShown === `panel:${p.id}` ? "block" : "none" }}><div className="nb-side" ref={(el) => attachSide(p.id, el)} /></div>)}
    </div>,
    own: ownPanels.map((p) => ({ id: p.id, title: p.title, icon: p.icon, minSize: p.minSize, maxInstances: p.maxInstances === undefined ? 1 : p.maxInstances, node: <div key={p.id} data-testid={`own-panel-${p.id}`} ref={(el) => attachSide(p.id, el)} style={{ position: "absolute", inset: 0, overflow: "auto" }} />,
      ...(p.maxInstances !== undefined && p.maxInstances !== 1 ? { nodeFor: (tabId: string) => <div key={`${p.id}#${tabId}`} data-testid={`own-panel-${p.id}`} data-tab={tabId} ref={(el) => attachOwn(p.id, tabId, el)} style={{ position: "absolute", inset: 0, overflow: "auto" }} /> } : {}) })),
    scope: <Scope selectedCount={multiNodes.length} rows={rowNodes.map((n) => ({ id: n.id, label: `${n.id}.${firstOut(n) ?? ""}`, values: scopesRef.current.get(n.id)?.buf ?? [], extra: extraFor(n.id), onMoveKey: (name: string, i: number, t: number) => { history.moveKey(n.id, name, i, t); force(); }, onSetParam: (name: string, v: unknown) => { history.setParam(n.id, name, v); force(); }, params: (registry.nodeTypes.get(n.type)?.params ?? []).map((pd) => ({ name: pd.name, value: n.params[pd.name] ?? pd.default, keys: n.tracks?.[pd.name] })) }))} fill={!!layout} wide={wideRef.current.rows} extra={selId ? extraFor(selId) : []} values={scopeRef.current.buf} label={selId && selOut ? `${selId}.${selOut}` : ""} info={info} onMoveKey={(name, i, t) => { if (selNode) { history.moveKey(selNode.id, name, i, t); force(); } }} onSetParam={(name, v) => { if (selNode) { history.setParam(selNode.id, name, v); force(); } }} params={selNode ? (registry.nodeTypes.get(selNode.type)?.params ?? []).map((pd) => ({ name: pd.name, value: selNode.params[pd.name] ?? pd.default, keys: selNode.tracks?.[pd.name] })) : []} />,
  };
  // With a ui-core layout that has a header panel (makeLayout sets `headerPanel`), the top bar is that panel: it folds, moves and docks like the others.
  useEffect(() => { const f = () => { host.send({ type: "stopAll" }); runStopHooks(); setRunning(false); }; window.addEventListener(STOP_ALL_EVENT, f); return () => window.removeEventListener(STOP_ALL_EVENT, f); }, [host]);
  const headerInLayout = Boolean(layout && (layout as { headerPanel?: boolean }).headerPanel);
  const topBar = <TopBar options={headerOptions?.()} extra={toolbarExtra} onStopAll={() => setRunning(false)} host={host} mode={mode} theme={theme} onTheme={() => setTheme((t) => (t === "dark" ? "light" : "dark"))} running={running} onToggle={() => setRunning((r) => !r)} onStep={() => { setRunning(false); tickOnce(); }} />;
  return (
    <HostInfoContext.Provider value={{ registry, graph }}>
    <div className="nb-app" style={{ ...style, colorScheme: theme, display: "flex", flexDirection: "column", gap: 8, padding: 8, boxSizing: "border-box", height: "100vh", background: "var(--nb-bg)", color: "var(--nb-fg)", fontFamily: "system-ui, sans-serif", fontSize: "var(--nb-font-body)" } as React.CSSProperties}>
    {wsAccent && <div data-testid="ws-accent-line" aria-hidden="true" style={{ position: "fixed", top: 0, left: 0, right: 0, height: "0.1875rem", background: "var(--uw-accent)", pointerEvents: "none", zIndex: 1000 }} />}
      <PanelSettings />
      <AdjustMode />
      <style>{ADJUST_STYLE}</style>
      <style>{`.nb-app button,.nb-app select,.nb-app input,.nb-app textarea{font:inherit}
/* Frameless by default (ui-core 0.16 policy B): no frame or fill at rest; a fill on hover (position and size never change), a ring on keyboard focus. Kept as they are: ON toggles (aria-pressed), tabs, [data-primary], [data-danger]. */
.nb-app button:not([aria-pressed="true"]):not([data-primary]):not([data-danger]):not([data-kind=choice]):not([role=tab]):not([role=option]){background:transparent!important;border-color:transparent!important;box-shadow:none!important}
.nb-app button:not([aria-pressed="true"]):not([data-primary]):not([data-danger]):not([data-kind=choice]):not([role=tab]):not([role=option]):hover:not(:disabled){background:var(--uw-control-hover,var(--nb-line))!important}
.nb-app button[role=option]:not([aria-selected="true"]):hover:not(:disabled){background:var(--uw-control-hover,var(--nb-line))}
.nb-app button[data-kind=choice]:hover:not(:disabled){background:var(--uw-control-hover,var(--nb-line))}
.nb-app button:not([data-danger]):hover:not(:disabled):not([aria-pressed="true"]):not([role=tab]){color:var(--nb-fg)}
.nb-app button:focus-visible,.nb-app select:focus-visible,.nb-app input:focus-visible{outline:calc(var(--nb-border-w) * 2) solid var(--nb-accent);outline-offset:calc(var(--nb-border-w) * -2)}
.nb-app button:disabled{opacity:.4}
.nb-side{padding:var(--nb-space-2) var(--nb-space-3);display:flex;flex-direction:column;gap:var(--nb-space-2);font-size:var(--nb-font-3)}
.nb-row{display:grid;grid-template-columns:var(--nb-label-w,6ch) minmax(0,1fr);align-items:center;column-gap:var(--nb-space-2)}
.nb-label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--nb-muted)}
.nb-row input[type=range]{width:100%;margin:0}
.uw-area:not([data-collapsed='true']) .uw-pa-stop-all{display:none}
.nb-side button{box-sizing:border-box;min-height:var(--nb-ctl-h);padding:0 var(--nb-space-3);border-radius:var(--nb-radius-lg);border:var(--nb-border-w) solid color-mix(in srgb,var(--nb-fg) 38%,var(--nb-panel));background:color-mix(in srgb,var(--nb-fg) 14%,var(--nb-panel));color:var(--nb-fg);cursor:pointer;text-align:center;font-weight:600;box-shadow:0 var(--nb-border-w) 0 color-mix(in srgb,var(--nb-bg) 70%,transparent)}
.nb-side button:hover:not(:disabled){background:color-mix(in srgb,var(--nb-fg) 22%,var(--nb-panel));border-color:var(--nb-accent)}
.nb-side button:active:not(:disabled){background:color-mix(in srgb,var(--nb-fg) 8%,var(--nb-panel));box-shadow:none;transform:translateY(var(--nb-border-w))}
.nb-side button:disabled{opacity:.45;cursor:default;box-shadow:none;font-weight:400}
.nb-side button.nb-primary{background:var(--nb-accent);color:var(--nb-on-accent);border-color:var(--nb-accent)}
.nb-side button.nb-primary:hover:not(:disabled){background:color-mix(in srgb,var(--nb-accent) 85%,var(--nb-fg))}
.nb-side svg{color:var(--nb-accent);background:var(--nb-bg);border-radius:var(--nb-radius-lg)}`}</style>
      {pendingOpen && <div role="dialog" aria-modal="true" aria-label={tr("未保存の変更", "Unsaved changes")} data-testid="replace-dialog" data-kind={pendingKind} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.45)", display: "grid", placeItems: "center", zIndex: 50 }}>
        <div style={{ ...card, padding: "var(--nb-space-4)", maxWidth: 420, color: "var(--nb-fg)", boxShadow: "var(--nb-shadow)" }}>
          <div style={{ fontWeight: 700, marginBottom: "var(--nb-space-2)" }}>{tr("今のグラフには未保存の変更があります", "The current graph has unsaved changes")}</div>
          <div style={{ color: "var(--nb-muted)", marginBottom: "var(--nb-space-3)" }}>{pendingKind === "new" ? tr("新規にすると、今の変更は失われます（元に戻せません）。", "Starting a new document replaces it, and the changes are lost (Undo cannot bring them back).") : tr("開いたファイルに置き換えると、今の変更は失われます（元に戻せません）。", "Opening the file replaces it, and the changes are lost (Undo cannot bring them back).")}</div>
          <div style={{ display: "flex", gap: "var(--nb-space-2)", justifyContent: "flex-end" }}>
            <button data-testid="replace-cancel" autoFocus onClick={() => setPendingOpen(null)} style={{ padding: "var(--nb-space-2) var(--nb-space-3)", cursor: "pointer" }}>{tr("やめる", "Cancel")}</button>
            <button data-testid="replace-confirm" onClick={() => applyOpened(pendingOpen, pendingFile)} style={{ padding: "var(--nb-space-2) var(--nb-space-3)", cursor: "pointer", color: "var(--nb-warn)" }}>{tr("置き換える", "Replace")}</button>
          </div></div></div>}
      {openError && <div data-testid="open-error" role="alert" style={{ ...card, padding: "var(--nb-space-2) var(--nb-space-3)", color: "var(--nb-warn)", flexShrink: 0 }}>ファイルを開けませんでした / Could not open the file: {openError} <button onClick={() => setOpenError(null)} style={{ marginLeft: 8, background: "none", border: "var(--nb-border-w) solid var(--nb-line)", color: "var(--nb-fg)", borderRadius: 6, cursor: "pointer" }}>×</button></div>}
      {!headerInLayout && !(layout as { headerless?: boolean } | undefined)?.headerless && <div style={card}>{topBar}</div>}
      {layout ? <div style={{ flex: 1, minHeight: 0, position: "relative" }}>{layout({ ...slots, header: topBar })}</div> : <>
        <div style={{ display: "flex", gap: 8, flex: 1, minHeight: 0 }}>
          <div style={{ ...card, width: 220 }}>{slots.library}</div>
          <div style={{ ...card, flex: 1, minWidth: 0, position: "relative" }}>{slots.canvas}</div>
          <div style={{ ...card, width: 320, overflow: "auto" }}>{slots.inspector}</div>
        </div>
        <div style={{ ...card, flexShrink: 0 }}>{slots.scope}</div>
      </>}
      {hintBar && <div style={{ ...card, flexShrink: 0 }}><HintBar label={typeof hintBar === "object" ? hintBar : undefined} /></div>}
    </div>
    </HostInfoContext.Provider>
  );
}
