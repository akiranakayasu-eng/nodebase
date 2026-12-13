import { tr, useLang } from "./i18n";
import { useEffect, useMemo, useRef, useState } from "react";
import { groupPorts, type Graph, type Registry } from "../../core/src";
import type { createHistory } from "../../core/src";
import { clear, edgeCurve, fitView, hitEdge, hitNode, hitPort, inputPos, marquee, nodeSize, outputPos, pan, screenToWorld, select, zoomAt, HEADER_H, NODE_WIDTH, PORT_R, type Selection, type UiEdge, type UiNode, type Viewport } from "../../ui-model/src";
import { portColor } from "./theme";

export type History = ReturnType<typeof createHistory>;
export interface NodeCanvasProps {
  graph: Graph; registry: Registry; history: History;
  selection: Selection; onSelection(s: Selection): void;
  /** called after any graph edit so the host can re-render / save */
  onChange(): void;
  width: number; height: number;
  /** double-click on empty canvas: ask the host to open the add-node menu at this world position */
  /** Optional: keep the view (pan/zoom) across unmount/mount (e.g. when a host re-mounts panels). */
  initialView?: Viewport; onViewChange?(v: Viewport): void;
  /** A short message for the user (a connection that could not be made, ...). */
  onNotice?(text: string): void;
  /** right-click on a node / line / empty space: ask the host to open its context menu */
  onContextRequest?(target: { kind: "node" | "edge" | "pane"; id?: string }, world: { x: number; y: number }, screen: { x: number; y: number }): void;
  /** `from` is set when a line was dragged from a port and released on empty space: the menu then lists only nodes that fit that port and connects the new node. */
  /** the node being placed (shown at the pointer at the current zoom) and what to do when it is placed or cancelled */
  /** a node type dropped on the canvas (from the Library): the host starts placing it at this canvas position */
  onPlaceStart?(p: Placing): void;
  placing?: Placing | null; onPlaceAt?(type: string, pos: [number, number], opts: PlaceOpts): void; onPlaceCancel?(): void;
  onAddRequest?(world: { x: number; y: number }, screen: { x: number; y: number }, from?: AddFrom): void;
}

/** A node picked in the add menu that follows the pointer until it is placed (click / Enter) or cancelled (Esc / right-click). */
export interface Placing { type: string; from?: AddFrom; screen?: { x: number; y: number } }
export interface PlaceOpts { from?: AddFrom; edge?: { from: [string, string]; to: [string, string] } }
export interface AddFrom { nodeId: string; port: string; side: "out" | "in" }

export function toUi(graph: Graph, registry: Registry): { nodes: UiNode[]; edges: UiEdge[]; types: Map<string, { ins: string[]; outs: string[] }> } {
  const nodes: UiNode[] = []; const types = new Map<string, { ins: string[]; outs: string[] }>();
  for (const n of graph.nodes) {
    const def = registry.nodeTypes.get(n.type);
    const gp = groupPorts(graph, n.type);
    const ins = def ? def.inputs(n.params).map((p) => p.name) : gp ? gp.inputs : [];
    const outs = def ? def.outputs(n.params).map((p) => p.name) : gp ? gp.outputs : [];
    types.set(n.id, { ins, outs });
    nodes.push({ id: n.id, pos: n.pos, inputs: ins, outputs: outs });
  }
  const edges: UiEdge[] = [];
  for (const e of graph.edges) {
    const a = types.get(e.from[0]); const b = types.get(e.to[0]); if (!a || !b) continue;
    const fi = a.outs.indexOf(e.from[1]); const ti = b.ins.indexOf(e.to[1]); if (fi < 0 || ti < 0) continue;
    edges.push({ from: [e.from[0], fi], to: [e.to[0], ti] });
  }
  return { nodes, edges, types };
}

type Drag =
  | { kind: "pan"; x: number; y: number }
  | { kind: "move"; ids: string[]; start: { x: number; y: number }; orig: Map<string, [number, number]> }
  | { kind: "marquee"; start: { x: number; y: number }; cur: { x: number; y: number }; add: boolean }
  | { kind: "wire"; fromNode: string; fromPort: string; cur: { x: number; y: number } };

export function NodeCanvas(p: NodeCanvasProps) {
  useLang();
  useLang();
  const [vp, setVpRaw] = useState<Viewport>(p.initialView ?? { x: 40, y: 40, zoom: 1 });
  const setVp = (f: Viewport | ((v: Viewport) => Viewport)) => setVpRaw((v) => { const n = typeof f === "function" ? f(v) : f; p.onViewChange?.(n); return n; });
  const [drag, setDrag] = useState<Drag | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const fitted = useRef(!!p.initialView);
  const ui = useMemo(() => toUi(p.graph, p.registry), [p.graph, p.registry, p.graph.nodes.length, p.graph.edges.length, JSON.stringify(p.graph.nodes.map((n) => n.pos))]);

  const doFit = () => setVp(fitView(ui.nodes.map((n) => ({ x: n.pos[0], y: n.pos[1], ...nodeSize(n) })), p.width, p.height));
  useEffect(() => { if (!fitted.current && p.width > 100 && p.height > 100 && ui.nodes.length) { fitted.current = true; doFit(); } }, [p.width, p.height, ui.nodes.length]);
  const local = (e: { clientX: number; clientY: number }) => {
    const r = svg.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const world = (e: { clientX: number; clientY: number }) => screenToWorld(vp, local(e));

  function onWheel(e: React.WheelEvent) { setVp((v) => zoomAt(v, local(e), -Math.sign(e.deltaY))); }
  function onDown(e: React.PointerEvent) {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    if (e.button === 1) { setDrag({ kind: "pan", x: e.clientX, y: e.clientY }); return; }
    if (e.button !== 0) return;
    const w = world(e); const add = e.shiftKey;
    const port = hitPort(ui.nodes, w);
    if (port && port.side === "out") { setDrag({ kind: "wire", fromNode: port.nodeId, fromPort: ui.types.get(port.nodeId)!.outs[port.index], cur: w }); return; }
    const n = hitNode(ui.nodes, w);
    if (n) {
      const sel = p.selection.has(n.id) && !add ? p.selection : select(p.selection, n.id, { add });
      p.onSelection(sel);
      const ids = [...sel]; const orig = new Map(ids.map((id) => [id, [...p.graph.nodes.find((x) => x.id === id)!.pos] as [number, number]]));
      setDrag({ kind: "move", ids, start: w, orig }); return;
    }
    const edge = hitEdge(ui.nodes, ui.edges, w);
    if (edge) {
      const a = ui.types.get(edge.from[0])!; const b = ui.types.get(edge.to[0])!;
      p.history.disconnect({ from: [edge.from[0], a.outs[edge.from[1]]], to: [edge.to[0], b.ins[edge.to[1]]] }); p.onChange(); return;
    }
    if (!add) p.onSelection(clear());
    setDrag({ kind: "marquee", start: w, cur: w, add });
  }
  function onMove(e: React.PointerEvent) {
    if (!drag) return;
    if (drag.kind === "pan") { setVp((v) => pan(v, e.clientX - drag.x, e.clientY - drag.y)); setDrag({ ...drag, x: e.clientX, y: e.clientY }); return; }
    const w = world(e);
    if (drag.kind === "move") {
      for (const id of drag.ids) { const o = drag.orig.get(id)!; p.history.moveNode(id, [o[0] + w.x - drag.start.x, o[1] + w.y - drag.start.y]); }
      p.onChange();
    } else setDrag({ ...drag, cur: w } as Drag);
  }
  function onUp(e: React.PointerEvent) {
    if (!drag) return;
    const w = world(e);
    if (drag.kind === "marquee") {
      const r = { x: drag.start.x, y: drag.start.y, w: w.x - drag.start.x, h: w.y - drag.start.y };
      p.onSelection(marquee(p.selection, ui.nodes, r, { add: drag.add }));
    } else if (drag.kind === "wire") {
      const port = hitPort(ui.nodes, w, PORT_R + 4);
      if (port && port.side === "in") { p.history.connect({ from: [drag.fromNode, drag.fromPort], to: [port.nodeId, ui.types.get(port.nodeId)!.ins[port.index]] }); p.onChange(); }
    }
    setDrag(null);
  }

  const curve = (a: { x: number; y: number }, b: { x: number; y: number }) => { const [p0, p1, p2, p3] = edgeCurve(a, b); return `M${p0.x},${p0.y} C${p1.x},${p1.y} ${p2.x},${p2.y} ${p3.x},${p3.y}`; };
  const byId = new Map(ui.nodes.map((n) => [n.id, n]));

  return (
    <div style={{ position: "relative", width: p.width, height: p.height }}>
    <button onClick={doFit} title="全体表示 / Fit" style={{ position: "absolute", right: 10, top: 10, zIndex: 5, padding: "var(--nb-space-1) var(--nb-space-3)", background: "var(--nb-panel)", color: "var(--nb-fg)", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: 6, cursor: "pointer" }}>{tr("⤢ 全体表示", "⤢ Fit")}</button>
    <svg ref={svg} width={p.width} height={p.height} onWheel={onWheel} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onDoubleClick={(e) => { const w = world(e); if (!hitNode(ui.nodes, w) && !hitPort(ui.nodes, w)) p.onAddRequest?.(w, local(e)); }}
      style={{ background: "var(--nb-bg)", touchAction: "none", display: "block" }} data-testid="node-canvas">
      <g transform={`translate(${vp.x},${vp.y}) scale(${vp.zoom})`}>
        {ui.edges.map((e, i) => { const a = byId.get(e.from[0])!; const b = byId.get(e.to[0])!;
          return <path key={i} d={curve(outputPos(a, e.from[1]), inputPos(b, e.to[1]))} fill="none" stroke="var(--nb-accent)" strokeWidth={2} />; })}
        {drag?.kind === "wire" && (() => { const a = byId.get(drag.fromNode)!; const i = ui.types.get(drag.fromNode)!.outs.indexOf(drag.fromPort);
          return <path d={curve(outputPos(a, i), drag.cur)} fill="none" stroke="var(--nb-muted)" strokeWidth={2} strokeDasharray="4 3" />; })()}
        {ui.nodes.map((n) => { const { h } = nodeSize(n); const sel = p.selection.has(n.id); const ntype = p.graph.nodes.find((x) => x.id === n.id)!.type; const missing = !p.registry.nodeTypes.has(ntype) && !groupPorts(p.graph, ntype);
          return (
            <g key={n.id} transform={`translate(${n.pos[0]},${n.pos[1]})`} data-node={n.id}>
              <rect width={NODE_WIDTH} height={h} rx={6} fill="var(--nb-panel)" stroke={missing ? "var(--nb-warn)" : sel ? "var(--nb-accent)" : "var(--nb-line)"} strokeWidth={sel ? 3 : 1.5} />
              <text x={10} y={HEADER_H - 9} fill="var(--nb-fg)" fontSize={13} fontWeight={600}>{missing ? "⚠ " : ""}{p.graph.nodes.find((x) => x.id === n.id)!.type}</text>
              {n.inputs.map((name, i) => <g key={"i" + i}><circle cx={0} cy={HEADER_H + 22 * (i + 0.5)} r={PORT_R} fill={portColor.bundle} /><text x={10} y={HEADER_H + 22 * (i + 0.5) + 4} fill="var(--nb-muted)" fontSize={11}>{name}</text></g>)}
              {n.outputs.map((name, i) => <g key={"o" + i}><circle cx={NODE_WIDTH} cy={HEADER_H + 22 * (i + 0.5)} r={PORT_R} fill={portColor.bundle} /><text x={NODE_WIDTH - 10} y={HEADER_H + 22 * (i + 0.5) + 4} fill="var(--nb-muted)" fontSize={11} textAnchor="end">{name}</text></g>)}
            </g>); })}
        {drag?.kind === "marquee" && <rect x={Math.min(drag.start.x, drag.cur.x)} y={Math.min(drag.start.y, drag.cur.y)} width={Math.abs(drag.cur.x - drag.start.x)} height={Math.abs(drag.cur.y - drag.start.y)} fill="var(--nb-accent)" fillOpacity={0.15} stroke="var(--nb-accent)" />}
      </g>
    </svg>
    </div>
  );
}