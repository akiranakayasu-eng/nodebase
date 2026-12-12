// nodebase のパネルを ui-core の配置に載せるデモ。橋（../bridge.ts）以外は、どちらのパッケージも相手を import しない。
// Demo: nodebase panels placed in a ui-core layout through the app-side bridge.
import { createRoot } from "react-dom/client";
import { useEffect, useRef, useState } from "react";
import { Registry, createHistory, type PanelDef, type PanelApi } from "../../../packages/core/src";
import { stdPlugin } from "../../../packages/std/src";
import { testlabPlugin, demoGraph } from "../../../packages/testlab/src";
import { NodeCanvas, Inspector, clear } from "./panels";
import { toUiCoreRegistry, toHostPanels, saveLayout, loadLayout, standardLayout } from "../bridge";
// @ts-expect-error plain ES modules pinned from ui-core (see vendor/ui-core/VERSION)
import { loadCore } from "../vendor/ui-core/core.js";
// @ts-expect-error
import { createRenderer } from "../vendor/ui-core/render.js";
import wasmUrl from "../vendor/ui-core/ui_core.wasm?url";
import "../vendor/ui-core/ui-web.css";

const APP_ID = "demo";
const registry = new Registry(); registry.use(stdPlugin); registry.use(testlabPlugin);
const graph = demoGraph(); const history = createHistory(graph);
let selection = clear(); let view: { x: number; y: number; zoom: number } | undefined;
// ^ kept here so re-mounting the panel keeps pan/zoom
 const subs = new Set<() => void>(); const bump = () => subs.forEach((f) => f());
function useBump() { const [, set] = useState(0); useEffect(() => { const f = () => set((n) => n + 1); subs.add(f); return () => { subs.delete(f); }; }, []); }

function CanvasPanel() {
  useBump(); const box = useRef<HTMLDivElement>(null); const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => { const ro = new ResizeObserver(() => setSize({ w: box.current!.clientWidth, h: box.current!.clientHeight })); ro.observe(box.current!); return () => ro.disconnect(); }, []);
  return <div ref={box} style={{ position: "absolute", inset: 0 }}>{size.w > 0 && <NodeCanvas graph={graph} registry={registry} history={history} selection={selection} onSelection={(s) => { selection = s; bump(); }} onChange={bump} initialView={view} onViewChange={(v) => { view = v; }} width={size.w} height={size.h} />}</div>;
}
function InspectorPanel() { useBump(); return <Inspector graph={graph} registry={registry} history={history} selectedId={[...selection][0]} onChange={bump} />; }

const reactPanel = (id: string, title: string, C: () => JSX.Element): PanelDef => ({ id, title, slot: "side", mount: (container) => { const r = createRoot(container as HTMLElement); r.render(<C />); return () => r.unmount(); } });
const panels = new Map<string, PanelDef>([["canvas", reactPanel("canvas", "Canvas", CanvasPanel)], ["inspector", reactPanel("inspector", "Inspector", InspectorPanel)]]);

const core = await loadCore(await (await fetch(wasmUrl)).arrayBuffer());
const reg = toUiCoreRegistry(panels, { canvas: { minInstances: 1, maxInstances: 1 }, inspector: { maxInstances: 1 } });
const standard = standardLayout(panels, "canvas");
let local: unknown = null; try { local = JSON.parse(localStorage.getItem("nodebase-demo-layout") ?? "null"); } catch { /* broken saved layout: use the standard one */ }
const saved = loadLayout(graph, APP_ID) ?? local;
const loaded = core.loadLayout({ input: saved ?? standard, registry: reg, standard }); const layout = loaded.layout;
// A layout saved by a newer version is shown as the standard one but never overwritten (tooNew).
const keepSaved = loaded.tooNew === true;
const host = toHostPanels(panels, () => ({} as PanelApi));
const api = createRenderer({ core, registry: reg, panels: host, root: document.getElementById("root"), layout, onChange: (l: unknown) => { if (keepSaved) return; saveLayout(graph, APP_ID, l); localStorage.setItem("nodebase-demo-layout", JSON.stringify(l)); (window as any).__layout = l; } });
(window as any).__demo = { api, graph, core };
