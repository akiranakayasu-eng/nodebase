// 試作の測定用ページ（ブランチ限定）。?impl=rf|svg &n=ノード数 &view=1|fit &small=1（機能試験用の小さなグラフ）
import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import { Registry, createHistory, type Graph, type NodeData, type EdgeData, type Plugin } from "../../packages/core/src";
import { NodeCanvas, themes } from "../../packages/ui/src";
import { RfCanvas, type RfPlugin } from "../../packages/ui-reactflow/src";
import { clear, type Selection, type Viewport } from "../../packages/ui-model/src";

const q = new URLSearchParams(location.search);
const impl = q.get("impl") ?? "rf"; const N = Number(q.get("n") ?? 12); const viewMode = q.get("view") ?? "1"; const withPlugin = q.get("plugin") === "1";

const benchPlugin: Plugin = { id: "bench", version: "0", register(h) {
  h.registerNodeType({ type: "bench.node", inputs: () => [{ name: "in", type: "number" }], outputs: () => [{ name: "out", type: "number" }], params: [], evaluate() {} });
  h.registerNodeType({ type: "bench.color", inputs: () => [{ name: "a", type: "color" }, { name: "b", type: "number" }], outputs: () => [{ name: "out", type: "color" }], params: [], evaluate() {} });
} };
const registry = new Registry(); registry.use(benchPlugin);

function build(n: number): Graph {
  const cols = Math.max(4, Math.round(Math.sqrt(n) * 1.5)); const nodes: NodeData[] = []; const edges: EdgeData[] = [];
  for (let i = 0; i < n; i++) {
    const colored = withPlugin && i % 5 === 4; const col = i % cols, row = Math.floor(i / cols);
    nodes.push({ id: "n" + i, type: i === 6 && withPlugin ? "group:g1" : colored ? "bench.color" : "bench.node", pos: [col * 220, row * 120], params: {} });
    if (col > 0) { const prev = nodes[i - 1]; const outP = prev.type === "group:g1" ? "y" : "out"; const inP = nodes[i].type === "group:g1" ? "x" : colored ? "a" : "in"; edges.push({ from: [prev.id, outP], to: ["n" + i, inP] }); }
  }
  const groups = withPlugin ? [{ id: "g1", nodes: [{ id: "i1", type: "bench.node", pos: [0, 0], params: {} }], edges: [], inputs: [{ name: "x", node: "i1", port: "in" }], outputs: [{ name: "y", node: "i1", port: "out" }] }] : [];
  return { schemaVersion: 2, plugins: [], nodes, edges, groups, assets: [] };
}
const graph = build(N); const history = createHistory(graph);
let selection: Selection = clear(); let view: Viewport | undefined = viewMode === "1" ? { x: 40, y: 40, zoom: 1 } : undefined; let rev = 0;
const subs = new Set<() => void>(); const bump = () => { rev++; subs.forEach((f) => f()); };
const rfPlugin: RfPlugin | undefined = withPlugin ? {
  nodeColor: (t) => (t === "bench.color" ? "#ff9f43" : t.startsWith("group:") ? "#9b6bff" : undefined),
  portColor: (_n, side, p) => (p.type === "color" ? "#ff00aa" : side === "out" && p.name === "y" ? "#00e5ff" : undefined),
  frames: () => [{ id: "f1", label: "Frame A", nodeIds: ["n0", "n1", "n4", "n5"], color: "#3ddc97" }],
} : undefined;

const w = (window as any);
w.bench = { graph, history, get selection() { return [...selection]; }, setSelection(ids: string[]) { selection = new Set(ids); bump(); }, get view() { return view; }, get rev() { return rev; }, impl, N };
const t0 = performance.now();

function Root() {
  const [, set] = useState(0); useEffect(() => { const f = () => set((x) => x + 1); subs.add(f); return () => { subs.delete(f); }; }, []);
  useEffect(() => { requestAnimationFrame(() => requestAnimationFrame(() => { w.__ready = performance.now() - t0; })); }, []);
  const common = { graph, registry, history, selection, onSelection: (s: Selection) => { selection = s; bump(); }, onChange: bump, width: 1280, height: 800, initialView: view, onViewChange: (v: Viewport) => { view = v; } };
  return <div style={{ ...themes.dark as any, width: 1280, height: 800 }}>{impl === "svg" ? <NodeCanvas {...common} /> : <RfCanvas {...common} rev={rev} plugin={rfPlugin} />}</div>;
}
createRoot(document.getElementById("root")!).render(<Root />);
