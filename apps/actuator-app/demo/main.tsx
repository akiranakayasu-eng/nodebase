// nodebase のパネルを ui-core の配置に載せるデモ。橋（../bridge.ts）以外は、どちらのパッケージも相手を import しない。
// Demo: nodebase panels placed in a ui-core layout through the app-side bridge.
import { createRoot } from "react-dom/client";
import { useEffect, useRef, useState } from "react";
import { Registry, createHistory, loadProject, saveProject, loadGraph, type Graph, type PanelDef, type PanelApi } from "../../../packages/core/src";
import { stdPlugin } from "../../../packages/std/src";
import { testlabPlugin, demoGraph } from "../../../packages/testlab/src";
import { NodeCanvas, Inspector, clear } from "./panels";
import { toUiCoreRegistry, toHostPanels, saveLayout, loadLayout } from "../bridge";
import { createOneUndo } from "../undo";
import type { Selection } from "../../../packages/ui-model/src";
// @ts-expect-error plain ES modules pinned from ui-core (see vendor/ui-core/VERSION)
import { loadCore } from "../../../packages/app-kit/vendor/ui-core/core.js";
// @ts-expect-error
import { createRenderer } from "../../../packages/app-kit/vendor/ui-core/render.js";
import wasmUrl from "../../../packages/app-kit/vendor/ui-core/ui_core.wasm?url";
import "../../../packages/app-kit/vendor/ui-core/ui-web.css";

const APP_ID = "demo";
const core = await loadCore(await (await fetch(wasmUrl)).arrayBuffer());
// ONE undo sequence for both documents: ui-core keeps the order, each document's history is an owner.
const one = createOneUndo(core);
const registry = new Registry(); registry.use(stdPlugin); registry.use(testlabPlugin);
// One project, two graphs, two node editors side by side, one inspector that follows the active editor.
const project = loadProject(saveProject({ schemaVersion: 3, docs: {}, graphs: { main: demoGraph(), second: loadGraph(JSON.stringify({ schemaVersion: 2, nodes: [
  { id: "l2", type: "dummy.lfo", pos: [40, 60], params: {} }, { id: "p2", type: "debug.probe", pos: [320, 60], params: {} }], edges: [{ from: ["l2", "out"], to: ["p2", "in"] }] })) } }));
const graph = project.graphs.main; // v2-style handle kept for the checks below
interface Editor { graph: Graph; history: ReturnType<typeof createHistory>; selection: Selection; view?: { x: number; y: number; zoom: number } }
const editors: Record<string, Editor> = Object.fromEntries(Object.entries({ canvas: "main", "canvas-b": "second" }).map(([kind, gid]) => { const history = createHistory(project.graphs[gid], { max: Infinity, onStep: one.onStep(gid) }); one.attach(gid, history); return [kind, { graph: project.graphs[gid], history, selection: clear() }]; }));
let active = "canvas";
const subs = new Set<() => void>(); const bump = () => subs.forEach((f) => f());
function useBump() { const [, set] = useState(0); useEffect(() => { const f = () => set((n) => n + 1); subs.add(f); return () => { subs.delete(f); }; }, []); }

function CanvasPanel({ kind }: { kind: string }) {
  useBump(); const box = useRef<HTMLDivElement>(null); const [size, setSize] = useState({ w: 0, h: 0 }); const ed = editors[kind];
  useEffect(() => { const ro = new ResizeObserver(() => setSize({ w: box.current!.clientWidth, h: box.current!.clientHeight })); ro.observe(box.current!); return () => ro.disconnect(); }, []);
  return <div ref={box} data-editor={kind} onPointerDown={() => { active = kind; bump(); }} style={{ position: "absolute", inset: 0, outline: active === kind ? "2px solid var(--nb-accent, #3ddc84)" : "none", outlineOffset: -2 }}>
    {size.w > 0 && <NodeCanvas graph={ed.graph} registry={registry} history={ed.history} selection={ed.selection} onSelection={(s) => { ed.selection = s; active = kind; bump(); }} onChange={bump} initialView={ed.view} onViewChange={(v) => { ed.view = v; }} width={size.w} height={size.h} />}</div>;
}
function InspectorPanel() { useBump(); const ed = editors[active]; return <div data-testid="inspector-of" data-active={active}><Inspector graph={ed.graph} registry={registry} history={ed.history} selectedId={[...ed.selection][0]} onChange={bump} /></div>; }

const reactPanel = (id: string, title: string, C: () => JSX.Element, extra: Partial<PanelDef> = {}): PanelDef => ({ id, title, ...extra, mount: (container) => { const r = createRoot(container as HTMLElement); r.render(<C />); return () => r.unmount(); } });
const panels = new Map<string, PanelDef>([["canvas", reactPanel("canvas", "Canvas A", () => <CanvasPanel kind="canvas" />, { minInstances: 1 })], ["canvas-b", reactPanel("canvas-b", "Canvas B", () => <CanvasPanel kind="canvas-b" />)], ["inspector", reactPanel("inspector", "Inspector", InspectorPanel)]]);

const reg = toUiCoreRegistry(panels);
const ar = (kind: string) => ({ tabs: [{ id: `t-${kind}`, kind }], active: 0, collapsed: false });
const standard = { version: 2, root: { axis: "h", ratio: 0.75, a: { axis: "h", ratio: 0.5, a: ar("canvas"), b: ar("canvas-b") }, b: ar("inspector") } };
let local: unknown = null; try { local = JSON.parse(localStorage.getItem("nodebase-demo-layout") ?? "null"); } catch { /* broken saved layout: use the standard one */ }
const saved = loadLayout(project, APP_ID) ?? local;
const loaded = core.loadLayout({ input: saved ?? standard, registry: reg, standard }); const layout = loaded.layout;
// A layout saved by a newer version is shown as the standard one but never overwritten (tooNew).
const keepSaved = loaded.tooNew === true;
const host = toHostPanels(panels, () => ({} as PanelApi));
const api = createRenderer({ core, registry: reg, panels: host, root: document.getElementById("root"), layout, onChange: (l: unknown) => { if (keepSaved) return; saveLayout(project, APP_ID, l); localStorage.setItem("nodebase-demo-layout", JSON.stringify(l)); (window as any).__layout = l; } });
window.addEventListener("keydown", (e) => { const t = e.target as HTMLElement | null; if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return; if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") { e.preventDefault(); if (e.shiftKey) one.redo(); else one.undo(); bump(); } });
(window as any).__demo = { one, api, graph, project, editors, core };
