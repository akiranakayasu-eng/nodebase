import { tr, useLang } from "./i18n";
// NodeEditor: the node screen drawn with React Flow (MIT, @xyflow/react, version pinned in packages/ui/package.json).
// React Flow types never leave this file: the public surface is NodeCanvasProps (+ plugin, rev, colorMode). To swap the renderer, replace this file only.
// Source of truth stays in core (graph + history). React Flow is a *controlled* view:
//  - nodes/edges are derived from `graph` on every render; every edit goes through `history` (one Undo stack)
//  - selection is owned by the host (`selection` / `onSelection`); viewport is owned by React Flow only (host just observes it)
// 基盤は汎用の描画部品だけ。アプリ名は入れない（プラグインで色・ポート色・枠を足す）。
import { nextId, freePos } from "./AddNodeMenu";
import { memo, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ReactFlow, MiniMap, Background, BackgroundVariant, Handle, Position, type Node, type Edge, type NodeChange, type EdgeChange, type Connection, type NodeProps, type ReactFlowInstance, NodeResizer, SelectionMode } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { groupPorts, connectProblem, GROUP_PREFIX, type Graph, type GroupDef } from "../../core/src";
import { familyId, familyLook } from "./nodeFamily";
import type { NodeCanvasProps, AddFrom } from "./NodeCanvas";
import { HEADER_H, NODE_WIDTH, PORT_GAP, PORT_R, PARAM_ROW_H } from "../../ui-model/src";
import { pinnedParams } from "./nodeParams";
import { ScrubLabel } from "./Inspector";
import { portColor, layoutPx } from "./theme";
import { commandItems, registerCommand, showContextMenu, notifyCommands } from "./commands";
import type { ContextItem } from "./ContextMenu";
import { FrameBox, NoteBox, containedIds, frameZ, COLOR_NAMES, TITLE_H, type Box, type FrameData as BoxFrameData, type NoteData } from "./canvasNotes";
import { IconButton } from "./Controls";
import { useViewPrefs, getViewPrefs, setViewPrefs, visibleGap } from "./viewPrefs";
import { autoLayout } from "./autolayout";
import { NumberBox } from "./NumberBox";
import { setOnSelection } from "./multiParams";

/** What a plugin can add to the canvas (no app names in the base). */
export interface RfPlugin {
  nodeColor?(type: string): string | undefined;
  portColor?(node: { id: string; type: string }, side: "in" | "out", port: { name: string; type: string }): string | undefined;
  /** Boxes drawn behind groups of nodes (visual frames). */
  frames?(graph: Graph): { id: string; label: string; nodeIds: string[]; color?: string }[];
}
export interface RfCanvasProps extends NodeCanvasProps {
  /** bump this when the graph was edited in place (cheap change detection for large graphs) */
  rev?: number;
  plugin?: RfPlugin;
  colorMode?: "light" | "dark";
  /** Draw the Fit / minimap buttons inside the canvas. A host that shows panel actions at the tab row turns this off. Default: true. */
  showControls?: boolean;
  /** Double-click on a group node: the host shows what is inside it. */
  onEnterGroup?(id: string): void;
  /** A patch (a small graph as JSON) was dropped from the Library or Help at this world position. */
  onDropPatch?(json: string, at: [number, number]): void;
}

interface PinV { name: string; value: number | boolean; min?: number; max?: number; def?: number | boolean }
interface PortV { name: string; color: string }
interface NbData extends Record<string, unknown> { type: string; label?: string; term?: { ja: string; en: string }; ins: PortV[]; outs: PortV[]; headerColor?: string; family?: { name: string; icon: string }; group?: { count: number }; pins?: PinV[]; onParam?(id: string, name: string, v: number | boolean): void; missing: boolean; muted?: boolean }
interface FrameData extends Record<string, unknown> { label: string; color?: string }

const nodeH = (d: { ins: unknown[]; outs: unknown[]; pins?: unknown[] }) => HEADER_H + Math.max(d.ins.length, d.outs.length, 1) * PORT_GAP + 8 + (d.pins?.length ? d.pins.length * PARAM_ROW_H + 4 : 0);

/** Language of node terms (NodeTypeDef.term), switched by the 和/EN icon on a node, apart from the UI language; kept for all nodes. */
const TERM_KEY = "nodebase.termLang";
let termLang: "ja" | "en" = (() => { try { return localStorage.getItem(TERM_KEY) === "en" ? "en" : "ja"; } catch { return "ja"; } })();
const termSubs = new Set<() => void>();
export const getTermLang = (): "ja" | "en" => termLang;
export function setTermLang(l: "ja" | "en"): void { termLang = l; try { localStorage.setItem(TERM_KEY, l); } catch { /* not kept */ } termSubs.forEach((f) => f()); }
const useTermLang = () => useSyncExternalStore((f) => { termSubs.add(f); return () => termSubs.delete(f); }, getTermLang);

const NbNode = memo(function NbNode({ id, data, selected }: NodeProps) {
  useLang(); // the drag hint on a parameter label follows the language
  const tl = useTermLang();
  const d = data as NbData; const h = nodeH(d);
  return (
    <div className="nb-node" data-node={id} style={{ width: NODE_WIDTH, height: h, boxSizing: "border-box", position: "relative", background: "var(--nb-node)", color: "var(--nb-fg)", borderRadius: 6, opacity: d.muted ? 0.5 : 1,
      border: `${selected ? 3 : 1.5}px ${d.muted ? "dashed" : "solid"} ${d.missing ? "var(--nb-warn)" : selected ? "var(--nb-accent)" : d.group ? "var(--nb-accent)" : "var(--nb-node-line)"}`,
      // a group looks like a stack of nodes: two more plates peek out behind it
      ...(d.group ? { boxShadow: "var(--nb-space-1) var(--nb-space-1) 0 0 var(--nb-node), var(--nb-space-1) var(--nb-space-1) 0 var(--nb-border-w) var(--nb-node-line), var(--nb-space-2) var(--nb-space-2) 0 0 var(--nb-node), var(--nb-space-2) var(--nb-space-2) 0 var(--nb-border-w) var(--nb-node-line)" } : {}) }}>
      <div className="nb-head" style={{ height: HEADER_H - 3, lineHeight: `${HEADER_H - 3}px`, padding: "0 var(--nb-space-3)", fontSize: "var(--nb-font-body)", fontWeight: 600, background: d.headerColor, color: d.headerColor ? "var(--nb-on-band)" : undefined, borderRadius: "var(--nb-radius-sm) var(--nb-radius-sm) 0 0", whiteSpace: "nowrap", overflow: "hidden", display: "flex", alignItems: "center", gap: "var(--nb-space-1)" }} title={d.family ? `${d.family.name} · ${d.label ? `${d.label} (${d.type})` : d.type}` : d.label ? `${d.label} (${d.type})` : d.type}>{d.missing ? "⚠ " : ""}{d.muted ? "⏸ " : ""}{d.family && <span aria-hidden data-testid="family-icon" style={{ opacity: 0.95 }}>{d.family.icon}</span>}<span style={{ overflow: "hidden", textOverflow: "ellipsis" }} title={d.term ? `${d.term.ja} / ${d.term.en}` : undefined}>{d.term ? d.term[tl] : d.label ?? d.type}</span>{d.term && <button className="nodrag" data-testid="term-lang" aria-label={tr("名前の言語（和／英）", "Name language (ja / en)")} title={tr("学術名を和英で切り替え（全ノード）", "Switch the scientific names between Japanese and English (all nodes)")} onClick={(e) => { e.stopPropagation(); setTermLang(tl === "ja" ? "en" : "ja"); }} style={{ marginLeft: "auto", flex: "0 0 auto", minWidth: 26, height: 16, lineHeight: 1, padding: "0 var(--nb-space-1)", fontSize: "var(--nb-font-small)", fontWeight: 600, fontFamily: "inherit", color: "inherit", background: "rgb(0 0 0 / .25)", border: "var(--nb-border-w) solid rgb(255 255 255 / .35)", borderRadius: 4, cursor: "pointer" }}>{tl === "ja" ? "和" : "EN"}</button>}{d.group && <span data-testid="group-badge" style={{ marginLeft: "auto", fontSize: "var(--nb-font-small)", background: "rgb(0 0 0 / .3)", borderRadius: "var(--nb-radius-lg)", padding: "0 var(--nb-space-2)" }}>⊞ {d.group.count}</span>}</div>
      {d.ins.map((p, i) => <span key={"il" + p.name} style={{ position: "absolute", left: 10, top: HEADER_H + PORT_GAP * (i + 0.5) - 7, fontSize: "var(--nb-font-section)", color: "var(--nb-muted)" }}>{p.name}</span>)}
      {d.outs.map((p, i) => <span key={"ol" + p.name} style={{ position: "absolute", right: 10, top: HEADER_H + PORT_GAP * (i + 0.5) - 7, fontSize: "var(--nb-font-section)", color: "var(--nb-muted)" }}>{p.name}</span>)}
      {d.pins?.map((q, i) => <div key={"pm" + q.name} data-testid="node-param" className="nodrag nowheel" style={{ position: "absolute", left: 8, right: 8, top: HEADER_H + Math.max(d.ins.length, d.outs.length, 1) * PORT_GAP + 4 + i * PARAM_ROW_H, height: PARAM_ROW_H, display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1.2fr)", columnGap: "var(--nb-space-2)", alignItems: "center", fontSize: "var(--nb-font-small)" }}>
        {typeof q.value === "number" ? <span style={{ color: "var(--nb-muted)", minWidth: 0, overflow: "hidden", display: "block" }}><ScrubLabel value={q.value} min={q.min} max={q.max} full={q.name} onCommit={(x) => d.onParam?.(id, q.name, x)}>{q.name}</ScrubLabel></span>
          : <span title={q.name} style={{ color: "var(--nb-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{q.name}</span>}
        {typeof q.value === "boolean" ? <input type="checkbox" aria-label={q.name} checked={q.value} onChange={(e) => d.onParam?.(id, q.name, e.target.checked)} style={{ justifySelf: "end", margin: 0 }} />
          : <NumberBox name={q.name} value={q.value} defaultValue={typeof q.def === "number" ? q.def : undefined} min={q.min} max={q.max} onCommit={(v) => d.onParam?.(id, q.name, v)} />}
      </div>)}
      {d.ins.map((p, i) => <Handle key={"i" + p.name} type="target" id={p.name} position={Position.Left} style={{ top: HEADER_H + PORT_GAP * (i + 0.5), width: PORT_R * 2, height: PORT_R * 2, background: p.color, border: "none" }} />)}
      {d.outs.map((p, i) => <Handle key={"o" + p.name} type="source" id={p.name} position={Position.Right} style={{ top: HEADER_H + PORT_GAP * (i + 0.5), width: PORT_R * 2, height: PORT_R * 2, background: p.color, border: "none" }} />)}
    </div>
  );
});
const FrameNode = memo(function FrameNode({ data }: NodeProps) {
  const d = data as FrameData;
  return <div className="nb-frame" style={{ width: "100%", height: "100%", border: `calc(var(--nb-border-w) * 2) dashed ${d.color ?? "var(--nb-muted)"}`, borderRadius: 10, background: "rgba(128,128,128,.08)", pointerEvents: "none", boxSizing: "border-box" }}>
    <span style={{ position: "absolute", left: 10, top: 4, fontSize: "var(--nb-font-body)", color: d.color ?? "var(--nb-muted)" }}>{d.label}</span></div>;
});
const nodeTypes = { nb: NbNode, frame: FrameNode, userframe: FrameBox, note: NoteBox };
const edgeStyle = { stroke: "var(--nb-accent)", strokeWidth: 2 };
const FRAME_PAD = 24;
/** Fit with room at the top for the "fit" button so it never covers a node. */
// Equal margins on all sides so the whole graph is centred and fills the canvas (the limiting side gets only fitV / fitSide of margin).
const FIT = { padding: { top: `${layoutPx.fitV}px`, right: `${layoutPx.fitSide}px`, bottom: `${layoutPx.fitV}px`, left: `${layoutPx.fitSide}px` } } as const;

export function RfCanvas(p: RfCanvasProps) {
  useLang();
  useLang();
  const pr = useRef(p); pr.current = p;
  const inst = useRef<ReactFlowInstance | null>(null);
  // Until the user moves the view, keep the whole graph fitted when the canvas size settles or changes.
  const auto = useRef(!p.initialView);
  // When the panel is opened again, the new size is measured by React Flow a frame later: fit after two frames, and keep the graph invisible (not moved) until then, so it never shows at the old transform first (no jump).
  const [veil, setVeil] = useState(false);
  useEffect(() => { if (p.width <= 100 || p.height <= 100) { if (auto.current) setVeil(true); return; }
    if (!(auto.current && inst.current)) { setVeil(false); return; }
    let r2 = 0; const r1 = requestAnimationFrame(() => { r2 = requestAnimationFrame(() => { if (auto.current) inst.current?.fitView(FIT); setVeil(false); }); }); return () => { cancelAnimationFrame(r1); cancelAnimationFrame(r2); }; }, [p.width, p.height]);
  // A node added outside the visible part (the free spot was elsewhere) is brought into view by fitting the whole graph.
  const nCount = useRef(p.graph.nodes.length); const skipFit = useRef(false);
  useEffect(() => {
    const n = p.graph.nodes.length; const grew = n > nCount.current; nCount.current = n; if (grew && skipFit.current) { skipFit.current = false; return; } /* a node placed by hand keeps the zoom and position */ const i = inst.current; const last = p.graph.nodes[n - 1];
    if (!grew || !i || !last) return; const v = i.getViewport();
    const sx = last.pos[0] * v.zoom + v.x, sy = last.pos[1] * v.zoom + v.y;
    if (sx < 0 || sy < 0 || sx + 150 * v.zoom > p.width || sy + 60 * v.zoom > p.height) i.fitView(FIT);
  });
  const cache = useRef(new Map<string, { x: number; y: number; sel: boolean; sig: string; node: Node }>());
  const nodesRef = useRef<Node[]>([]);
  const prefs = useViewPrefs(); const [zoom, setZoom] = useState(1); const [shiftDown, setShiftDown] = useState(false); const [altDown, setAltDown] = useState(false); const [spaceDown, setSpaceDown] = useState(false); const [midDown, setMidDown] = useState(false); const [connecting, setConnecting] = useState(false); const [marquee, setMarquee] = useState(false);
  // A lost key-up (window switch, screenshot shortcut, focus in a field) must not leave Shift "held" for good: React Flow would then keep adding
  // to the selection on every click. Every pointer event carries the real modifier state, so we release what the pointer says is not held.
  const rfShift = useRef(false);
  useEffect(() => { const sync = (e: PointerEvent) => { if (!e.shiftKey) { setShiftDown(false); if (rfShift.current) { rfShift.current = false; document.dispatchEvent(new KeyboardEvent("keyup", { key: "Shift", code: "ShiftLeft", bubbles: true })); } } if (!e.altKey) setAltDown(false); }; window.addEventListener("pointerdown", sync, true); window.addEventListener("pointermove", sync, true); return () => { window.removeEventListener("pointerdown", sync, true); window.removeEventListener("pointermove", sync, true); }; }, []);
  useEffect(() => { const d = (e: KeyboardEvent) => { if (e.key === "Shift") { setShiftDown(true); rfShift.current = true; } if (e.key === "Alt") setAltDown(true); if (e.key === " " && !(e.target as HTMLElement | null)?.closest?.("input, textarea, [contenteditable]")) setSpaceDown(true); }; const u = (e: KeyboardEvent) => { if (e.key === "Shift") { setShiftDown(false); rfShift.current = false; } if (e.key === "Alt") setAltDown(false); if (e.key === " ") setSpaceDown(false); }; const b = () => { setShiftDown(false); setAltDown(false); }; window.addEventListener("keydown", d); window.addEventListener("keyup", u); window.addEventListener("blur", b); return () => { window.removeEventListener("keydown", d); window.removeEventListener("keyup", u); window.removeEventListener("blur", b); }; }, []);
  const [selEdges, setSelEdges] = useState<Set<string>>(new Set());
  const edgeById = useRef(new Map<string, { from: [string, string]; to: [string, string] }>());

  const cacheGraph = useRef(p.graph);
  const onParamCb = useRef((id: string, name: string, v: number | boolean) => { const { history, onChange, graph, registry, selection } = pr.current; setOnSelection(history, registry, graph.nodes, selection, id, name, v); onChange(); }).current; // with several nodes selected, a control on one of them sets the same parameter on all of them (one undo step)
  const nodes = useMemo(() => {
    const out: Node[] = []; const seen = new Set<string>(); const c = cache.current; if (cacheGraph.current !== p.graph) { c.clear(); cacheGraph.current = p.graph; } // another level (inside a group): same ids, other nodes
    const pl = p.plugin;
    for (const n of p.graph.nodes) {
      const def = p.registry.nodeTypes.get(n.type); const gp = groupPorts(p.graph, n.type);
      const ins = def ? def.inputs(n.params) : gp ? gp.inputs.map((name) => ({ name, type: "bundle" })) : [];
      const outs = def ? def.outputs(n.params) : gp ? gp.outputs.map((name) => ({ name, type: "bundle" })) : [];
      const sel = p.selection.has(n.id);
      const muted = n.params["$mute"] === true; const sig = (muted ? "M" : "") + (def?.label ? tr(def.label.ja, def.label.en) + "|" : "") + n.type + "|" + ins.map((x) => x.name + x.type).join(",") + "|" + outs.map((x) => x.name + x.type).join(",");
      const pins: PinV[] = pinnedParams(def, n.params).map((pd) => ({ name: pd.name, value: (n.params[pd.name] ?? pd.default) as number | boolean, min: pd.min, max: pd.max, def: pd.default as number | boolean }));
      const sigP = sig + "|P" + JSON.stringify(pins);
      const hit = c.get(n.id); seen.add(n.id);
      if (n.type === "std.frame" || n.type === "std.note") {
        const isNote = n.type === "std.note"; const w = Number(n.params.width ?? (isNote ? 280 : 320)); const collapsed = isNote && n.params.collapsed === true; const h = collapsed ? TITLE_H : Number(n.params.height ?? (isNote ? 160 : 200));
        const fsig = sig + `|F${w}x${h}${JSON.stringify([n.params.label, n.params.title, n.params.text, n.params.textEn, n.params.color, collapsed])}`; if (hit && hit.sig === fsig && hit.x === n.pos[0] && hit.y === n.pos[1] && hit.sel === sel) { out.push(hit.node); continue; }
        const onSet = (id: string, patch: Record<string, unknown>) => { const { history, onChange } = pr.current; history.batch("editBox", () => { for (const [k, v] of Object.entries(patch)) history.setParam(id, k, v); }); onChange(); };
        const onMenu = (e: React.MouseEvent, id: string) => { e.preventDefault(); e.stopPropagation(); pr.current.onSelection(new Set([id])); showContextMenu(e, boxMenu([id]), tr("枠・説明", "Frame / Note")); };
        const fnode: Node = isNote
          ? { id: n.id, type: "note", position: { x: n.pos[0], y: n.pos[1] }, selected: sel, style: { width: w, height: h }, data: { title: String(n.params.title ?? "Note"), text: String(n.params.text ?? ""), textEn: String(n.params.textEn ?? ""), collapsed, color: Number(n.params.color ?? 5), onSet, onMenu } as NoteData }
          : { id: n.id, type: "userframe", position: { x: n.pos[0], y: n.pos[1] }, selected: sel, zIndex: frameZ(w, h), style: { width: w, height: h }, data: { label: String(n.params.label ?? "Frame"), color: Number(n.params.color ?? 5), onSet, onMenu } as BoxFrameData };
        c.set(n.id, { x: n.pos[0], y: n.pos[1], sel, sig: fsig, node: fnode }); out.push(fnode); continue;
      }
      if (hit && hit.x === n.pos[0] && hit.y === n.pos[1] && hit.sel === sel && hit.sig === sigP) { out.push(hit.node); continue; }
      const fam = familyLook(p.registry, familyId(def, n.type));
      const colorOf = (side: "in" | "out", q: { name: string; type: string }) => pl?.portColor?.({ id: n.id, type: n.type }, side, q) ?? portColor[q.type] ?? portColor.bundle;
      const data: NbData = { type: n.type, label: def?.label ? tr(def.label.ja, def.label.en) : undefined, term: def?.term, ins: ins.map((q) => ({ name: q.name, color: colorOf("in", q) })), outs: outs.map((q) => ({ name: q.name, color: colorOf("out", q) })), headerColor: pl?.nodeColor?.(n.type) ?? fam.color, family: { name: fam.name, icon: fam.icon }, pins, onParam: onParamCb, ...(gp ? { group: { count: ((p.graph.groups as GroupDef[]).find((g) => `${GROUP_PREFIX}${g.id}` === n.type)?.nodes.length ?? 0) } } : {}), missing: !def && !gp, muted };
      const node: Node = { id: n.id, type: "nb", position: { x: n.pos[0], y: n.pos[1] }, selected: sel, data, initialWidth: NODE_WIDTH, initialHeight: nodeH(data) };
      c.set(n.id, { x: n.pos[0], y: n.pos[1], sel, sig: sigP, node }); out.push(node);
    }
    if (c.size > seen.size) for (const k of [...c.keys()]) if (!seen.has(k)) c.delete(k);
    const frames = pl?.frames?.(p.graph) ?? [];
    const fr: Node[] = frames.map((f) => {
      const ms = out.filter((n) => f.nodeIds.includes(n.id)); if (!ms.length) return null;
      const x0 = Math.min(...ms.map((n) => n.position.x)) - FRAME_PAD, y0 = Math.min(...ms.map((n) => n.position.y)) - FRAME_PAD - 14;
      const x1 = Math.max(...ms.map((n) => n.position.x + NODE_WIDTH)) + FRAME_PAD, y1 = Math.max(...ms.map((n) => n.position.y + nodeH(n.data as NbData))) + FRAME_PAD;
      return { id: "frame:" + f.id, type: "frame", position: { x: x0, y: y0 }, data: { label: f.label, color: f.color } as FrameData, style: { width: x1 - x0, height: y1 - y0 }, zIndex: -1, draggable: false, selectable: false, focusable: false, deletable: false } as Node;
    }).filter(Boolean) as Node[];
    return fr.length ? [...fr, ...out] : out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.graph, p.registry, p.selection, p.plugin, p.rev ?? {}]);

  // "Show only near the selection": nodes within `focus` hops (wires followed both ways) of the selected nodes; no selection = everything
  const near = useMemo(() => {
    if (!prefs.focus || !p.selection.size) return null; const adj = new Map<string, string[]>();
    for (const e of p.graph.edges) { (adj.get(e.from[0]) ?? adj.set(e.from[0], []).get(e.from[0])!).push(e.to[0]); (adj.get(e.to[0]) ?? adj.set(e.to[0], []).get(e.to[0])!).push(e.from[0]); }
    const seen = new Set<string>([...p.selection]); let ring = [...seen]; for (let h = 0; h < prefs.focus; h++) { const nx: string[] = []; for (const id of ring) for (const o of adj.get(id) ?? []) if (!seen.has(o)) { seen.add(o); nx.push(o); } ring = nx; }
    return seen;
  }, [prefs.focus, p.selection, p.graph, p.rev ?? {}]);
  const shownNodes = useMemo(() => (near ? nodes.map((n) => (n.type === "nb" && !near.has(n.id) ? { ...n, hidden: true } : n)) : nodes), [nodes, near]);
  nodesRef.current = nodes;
  const altRef = useRef(false); altRef.current = altDown;
  const boxIds = (): string[] => [...pr.current.selection].filter((id) => { const t = pr.current.graph.nodes.find((x) => x.id === id)?.type; return t === "std.frame" || t === "std.note"; });
  const setColor = (ids: string[], i: number) => { const { history, onChange } = pr.current; history.batch("boxColor", () => { for (const id of ids) history.setParam(id, "color", i); }); onChange(); };
  /** Fit a Frame around what it holds (nodes whose centre is inside it): the box becomes their bounding box plus room, one Undo step. */
  const fitFrame = (id: string) => { const { history, graph, onChange } = pr.current; const boxes = boxesOf(); const me = boxes.find((b) => b.id === id); if (!me || graph.nodes.find((x) => x.id === id)?.type !== "std.frame") return; const inside = containedIds(me, boxes).map((k) => boxes.find((b) => b.id === k)!); if (!inside.length) return;
    const x0 = Math.min(...inside.map((b) => b.x)) - FRAME_PAD, y0 = Math.min(...inside.map((b) => b.y)) - FRAME_PAD - TITLE_H, x1 = Math.max(...inside.map((b) => b.x + b.w)) + FRAME_PAD, y1 = Math.max(...inside.map((b) => b.y + b.h)) + FRAME_PAD;
    history.batch("fitFrame", () => { history.moveNode(id, [x0, y0]); history.setParam(id, "width", Math.round(x1 - x0)); history.setParam(id, "height", Math.round(y1 - y0)); }); onChange(); };
  const boxMenu = (ids: string[]): ContextItem[] => [...COLOR_NAMES.map((c, i) => ({ id: `box.color.${i}`, label: tr(c.ja, c.en), run: () => setColor(ids, i), sep: false })), { id: "box.fit", label: tr("中のノードに合わせて枠を広げる・縮める", "Fit the frame to its nodes"), run: () => fitFrame(ids[0]), sep: true, disabled: pr.current.graph.nodes.find((x) => x.id === ids[0])?.type !== "std.frame" }];
  const boxAct = useRef({ boxIds, setColor, fitFrame }); boxAct.current = { boxIds, setColor, fitFrame };
  useEffect(() => {
    const A = () => boxAct.current;
    const off = [
      ...COLOR_NAMES.map((c, i) => registerCommand({ id: `box.color.${i}`, menu: "Edit", group: 4, ja: `枠・説明の色: ${c.ja}`, en: `Frame / Note colour: ${c.en}`, enabled: () => A().boxIds().length > 0, run: () => A().setColor(A().boxIds(), i) })),
      registerCommand({ id: "box.fit", menu: "Edit", group: 4, ja: "枠を中のノードに合わせる", en: "Fit frame to its nodes", enabled: () => A().boxIds().length === 1, run: () => A().fitFrame(A().boxIds()[0]) }),
    ];
    return () => off.forEach((f) => f());
  }, []);
  useEffect(() => { notifyCommands(); }, [p.selection]);
  /** Every node's box in graph coordinates (size from what React Flow measured, else what we gave it). */
  const boxesOf = (): Box[] => { const { graph } = pr.current; return graph.nodes.map((g) => { const rn = nodesRef.current.find((x) => x.id === g.id); const w = Number(rn?.measured?.width ?? rn?.initialWidth ?? (rn?.style as { width?: number } | undefined)?.width ?? NODE_WIDTH), h = Number(rn?.measured?.height ?? rn?.initialHeight ?? (rn?.style as { height?: number } | undefined)?.height ?? 60); return { id: g.id, x: g.pos[0], y: g.pos[1], w, h, frame: g.type === "std.frame" }; }); };
  // a connected input's line picked up by the pointer (see startPick)
  const [pick, setPick] = useState<{ id: string; from: [string, string]; x: number; y: number } | null>(null);
  const [hoverEdge, setHoverEdge] = useState<string | null>(null);
  const edgesKey = [p.graph.edges, p.graph.edges.length, p.graph.nodes.length] as const;
  const edges = useMemo(() => {
    const m = new Map<string, { from: [string, string]; to: [string, string] }>(); const out: Edge[] = [];
    for (const e of p.graph.edges) {
      const id = `${e.from[0]}:${e.from[1]}->${e.to[0]}:${e.to[1]}`; m.set(id, e);
      // wire colour = the signal type of the output it comes from (same colour as that port's dot)
      const sn = p.graph.nodes.find((n) => n.id === e.from[0]); const sd = sn && p.registry.nodeTypes.get(sn.type); const sp = sd?.outputs(sn!.params).find((q) => q.name === e.from[1]);
      const color = sp ? (p.plugin?.portColor?.({ id: sn!.id, type: sn!.type }, "out", sp) ?? portColor[sp.type] ?? portColor.bundle) : portColor.bundle;
      out.push({ id, source: e.from[0], sourceHandle: e.from[1], target: e.to[0], targetHandle: e.to[1], hidden: id === pick?.id, selected: selEdges.has(id), style: { ...edgeStyle, stroke: color, ...(id === hoverEdge ? { strokeWidth: 4, filter: "drop-shadow(0 0 var(--nb-space-1) var(--nb-accent))" } : {}) } });
    }
    edgeById.current = m; return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...edgesKey, selEdges, pick?.id, hoverEdge]);

  const onNodesChange = useCallback((changes: NodeChange[]) => {
    const { history, graph, onChange, onSelection, selection } = pr.current; let moved = false; let sel: Set<string> | null = null;
    // a Frame carries the nodes inside it (Alt = the box alone); nodes that move by themselves in the same drag (a multi-selection) are not moved twice. Every tick records the same set (even a zero move), so the whole drag stays ONE Undo step.
    const own = new Set<string>(); for (const c of changes) if (c.type === "position" && c.position) own.add(c.id);
    history.batch("moveNodes", () => { for (const c of changes) if (c.type === "position" && c.position) {
      const gn = graph.nodes.find((x) => x.id === c.id);
      if (gn?.type === "std.frame" && !altRef.current) { const dx = c.position.x - gn.pos[0], dy = c.position.y - gn.pos[1]; { const boxes = boxesOf(); const me = boxes.find((b) => b.id === c.id); if (me) for (const id of containedIds(me, boxes)) if (!own.has(id)) { const o = graph.nodes.find((x) => x.id === id); if (o) history.moveNode(id, [o.pos[0] + dx, o.pos[1] + dy]); } } }
      history.moveNode(c.id, [c.position.x, c.position.y]); moved = true; } });
    for (const c of changes) {
      if (c.type === "select" && !c.id.startsWith("frame:")) { sel ??= new Set(selection); if (c.selected) sel.add(c.id); else sel.delete(c.id); }
    }
    void graph; if (moved) onChange();
    if (sel) onSelection(sel);
  }, []);
  const onEdgesChange = useCallback((changes: EdgeChange[]) => {
    setSelEdges((cur) => { let n: Set<string> | null = null; for (const c of changes) if (c.type === "select") { n ??= new Set(cur); if (c.selected) n.add(c.id); else n.delete(c.id); } return n ?? cur; });
  }, []);
  // Dropping a lone node onto a line puts it in the middle: A -> node -> B (one Undo undoes it).
  // While the user has not moved the view, keep everything in view when the canvas size changes (panels settle after the first draw)
  useEffect(() => { if (!auto.current || !p.width || !p.height) return; const t = window.setTimeout(() => { if (auto.current) inst.current?.fitView(FIT); }, 120); return () => window.clearTimeout(t); }, [p.width, p.height]);
  // Minimap: shown by default; button + Shift+M toggle it; the choice is kept. It is not part of the Fit calculation (nodes may sit under it).
  useEffect(() => {
    const set = (n: number) => setViewPrefs({ focus: n });
    const off = [
      registerCommand({ id: "canvas.focus", menu: "View", group: 3, ja: "選んだノードの近くだけ表示", en: "Show only near the selection", checked: () => getViewPrefs().focus > 0, run: () => set(getViewPrefs().focus ? 0 : 2) }),
      ...[1, 2, 3].map((n) => registerCommand({ id: `canvas.focus${n}`, menu: "View", group: 3, ja: `近く: ${n} つ先まで`, en: `Near: ${n} hop${n > 1 ? "s" : ""}`, checked: () => getViewPrefs().focus === n, run: () => set(n) })),
    ];
    return () => off.forEach((f) => f());
  }, []);
  const mini = prefs.minimap; const toggleMini = () => setViewPrefs({ minimap: !getViewPrefs().minimap });
  // View keys (sent by the host): fit selection (NumPad .), 100% (Ctrl+1), fit all now (Home / Ctrl+0)
  useEffect(() => {
    const sel = () => { const ids = [...pr.current.selection]; if (ids.length) inst.current?.fitView({ ...FIT, nodes: ids.map((id) => ({ id })), duration: 150 }); else inst.current?.fitView(FIT); };
    const one = () => { const v = inst.current?.getViewport(); if (v) inst.current?.setViewport({ ...v, zoom: 1 }, { duration: 150 }); };
    const all = () => { auto.current = true; inst.current?.fitView(FIT); };
    window.addEventListener("nodebase:fit-selection", sel); window.addEventListener("nodebase:zoom-100", one); window.addEventListener("nodebase:fit-all", all);
    return () => { window.removeEventListener("nodebase:fit-selection", sel); window.removeEventListener("nodebase:zoom-100", one); window.removeEventListener("nodebase:fit-all", all); };
  }, []);
  // Auto layout (button / menu): left to right along the connections. Selected nodes only, or all. One Undo step; snaps to the grid when snap is on.
  useEffect(() => {
    const run = () => {
      const { graph, history, selection, onChange, onNotice } = pr.current; const sel = new Set([...selection]);
      const all = nodesRef.current.filter((n) => n.type === "nb"); const target = sel.size > 1 || (sel.size === 1 && false) ? all.filter((n) => sel.has(n.id)) : all;
      if (!target.length) return;
      const ln = target.map((n) => ({ id: n.id, w: NODE_WIDTH, h: nodeH(n.data as NbData), x: n.position.x, y: n.position.y }));
      const pos = autoLayout(ln, graph.edges.map((e) => ({ from: e.from[0], to: e.to[0] })), getViewPrefs().snap ? getViewPrefs().gridSize : 0);
      history.batch("autolayout", () => { for (const [id, [x, y]] of pos) history.moveNode(id, [x, y]); });
      onChange(); onNotice?.(sel.size > 1 ? "選んだノードを整理しました / Arranged the selected nodes" : "ノードを整理しました / Arranged the nodes");
      auto.current = true; window.setTimeout(() => inst.current?.fitView(FIT), 150);
    };
    window.addEventListener("nodebase:auto-layout", run); return () => window.removeEventListener("nodebase:auto-layout", run);
  }, []);
  // The host asks for a full view after the panel layout changed (the size settles a moment later).
  useEffect(() => { let t: number | undefined; const f = () => { window.clearTimeout(t); t = window.setTimeout(() => { auto.current = true; inst.current?.fitView(FIT); }, 250); }; window.addEventListener("nodebase:fit-view", f); return () => { window.clearTimeout(t); window.removeEventListener("nodebase:fit-view", f); }; }, []);
  // A panel asked to reveal nodes (host.select(ids, { reveal: true })): centre the first one, keeping the zoom.
  useEffect(() => {
    const f = (e: Event) => { const ids = (e as CustomEvent<string[]>).detail ?? [], i = inst.current; if (!i || !ids.length) return; const n = i.getNode(ids[0]); if (!n) return;
      const w = n.measured?.width ?? n.width ?? 160, h = n.measured?.height ?? n.height ?? 60; auto.current = false; void i.setCenter(n.position.x + w / 2, n.position.y + h / 2, { zoom: i.getZoom(), duration: 250 }); };
    window.addEventListener("nodebase:reveal", f); return () => window.removeEventListener("nodebase:reveal", f);
  }, []);
  const dragStart = useCallback(() => { pr.current.history.beginGesture(); }, []);
  const dragEnd = useCallback(() => { pr.current.history.endGesture(); }, []);
  const onNodeDragStop = useCallback((_: unknown, dragged: Node) => {
    pr.current.history.endGesture(); // the whole drag is one Undo step, however long the pointer rested
    const { graph, registry, history, onChange } = pr.current; const n = graph.nodes.find((x) => x.id === dragged.id); if (!n) return;
    if (graph.edges.some((e) => e.from[0] === n.id || e.to[0] === n.id)) return;
    const def = registry.nodeTypes.get(n.type); const ins = def?.inputs(n.params) ?? [], outs = def?.outputs(n.params) ?? []; if (!ins.length || !outs.length) return;
    const h = (id: string) => { const m = graph.nodes.find((x) => x.id === id); const d = m && registry.nodeTypes.get(m.type); return HEADER_H + Math.max(d ? d.inputs(m!.params).length : 1, d ? d.outputs(m!.params).length : 1, 1) * PORT_GAP + 8; };
    const cx = n.pos[0] + NODE_WIDTH / 2, cy = n.pos[1] + h(n.id) / 2;
    for (const e of graph.edges) {
      const a = graph.nodes.find((x) => x.id === e.from[0]), b = graph.nodes.find((x) => x.id === e.to[0]); if (!a || !b) continue;
      const x1 = a.pos[0] + NODE_WIDTH, y1 = a.pos[1] + h(a.id) / 2, x2 = b.pos[0], y2 = b.pos[1] + h(b.id) / 2;
      const dx = x2 - x1, dy = y2 - y1, L = dx * dx + dy * dy || 1; const t = Math.max(0, Math.min(1, ((cx - x1) * dx + (cy - y1) * dy) / L));
      if (Math.hypot(cx - (x1 + t * dx), cy - (y1 + t * dy)) > 36) continue;
      const first = { from: [e.from[0], e.from[1]] as [string, string], to: [n.id, ins[0].name] as [string, string] }, second = { from: [n.id, outs[0].name] as [string, string], to: [e.to[0], e.to[1]] as [string, string] };
      if (connectProblem(graph, registry, first) || connectProblem(graph, registry, second)) continue;
      history.batch("insert", () => { history.disconnect(e); if (!history.connect(first)) return; history.connect(second); });
      onChange(); return;
    }
  }, []);
  // Placing a node picked in the add menu (Blender style): it follows the pointer at the current zoom; click / Enter places it
  // (on a line: between the line's ends), Esc or right-click cancels. Zoom and view do not change.
  const [ghost, setGhost] = useState<{ x: number; y: number } | null>(null);
  const placingRef = useRef(p.placing ?? null); placingRef.current = p.placing ?? null;
  useEffect(() => { if (!p.placing) { setGhost(null); setHoverEdge(null); return; } const r = box.current?.getBoundingClientRect(); setGhost((g) => g ?? (p.placing!.screen ? { x: p.placing!.screen.x, y: p.placing!.screen.y } : r ? { x: r.width / 2, y: r.height / 2 } : { x: 100, y: 100 })); }, [p.placing]);
  const edgeAt = (cx: number, cy: number) => { const el = document.elementFromPoint(cx, cy)?.closest(".react-flow__edge"); return el?.getAttribute("data-id") ?? null; };
  const placeAt = (cx: number, cy: number) => {
    const pl = placingRef.current, i = inst.current; if (!pl || !i) return;
    const w = i.screenToFlowPosition({ x: cx, y: cy }); const eid = edgeAt(cx, cy); const edge = eid ? edgeById.current.get(eid) : undefined;
    const g = pr.current.graph, snap = prefs.snap !== shiftDown, gs = prefs.gridSize;
    let x = w.x - layoutPx.ghostW / 2, y = w.y - layoutPx.ghostH / 2; if (snap) { x = Math.round(x / gs) * gs; y = Math.round(y / gs) * gs; }
    skipFit.current = true; void g; pr.current.onPlaceAt?.(pl.type, [x, y], { from: pl.from, edge: edge ? { from: edge.from, to: edge.to } : undefined });
  };
  // Esc / Enter while a node follows the pointer. Registered once (not per placing) so the key is never missed in the gap before an effect re-runs.
  const placeAtRef = useRef(placeAt); placeAtRef.current = placeAt;
  const onCancelRef = useRef(p.onPlaceCancel); onCancelRef.current = p.onPlaceCancel;
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!placingRef.current) return;
      if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); onCancelRef.current?.(); }
      else if (e.key === "Enter") { const r = box.current?.getBoundingClientRect(); const g = ghostRef.current ?? (placingRef.current.screen ? { x: placingRef.current.screen.x, y: placingRef.current.screen.y } : null); if (r && g) { e.stopPropagation(); e.preventDefault(); placeAtRef.current(r.left + g.x, r.top + g.y); } }
    };
    window.addEventListener("keydown", key, true); return () => window.removeEventListener("keydown", key, true);
  }, []);
  const ghostRef = useRef<{ x: number; y: number } | null>(null); ghostRef.current = ghost;
  // While a line is dragged from a port: ports it can connect to glow, the others dim, and the reason shows when the pointer is over one that cannot.
  const [connReason, setConnReason] = useState<{ x: number; y: number; text: string } | null>(null);
  useEffect(() => {
    const from = connectFrom.current; const root = box.current;
    if (!connecting || !from || !root) { setConnReason(null); return; }
    const reasons = new Map<Element, string | null>();
    root.querySelectorAll<HTMLElement>(".react-flow__handle").forEach((h) => {
      const n = h.getAttribute("data-nodeid"), port = h.getAttribute("data-handleid"); if (!n || !port) return;
      const isSrc = h.classList.contains("source");
      let why: string | null;
      if (from.side === "out" ? isSrc : !isSrc) why = isSrc ? "出力どうしはつなげません / Outputs cannot connect to outputs" : "入力どうしはつなげません / Inputs cannot connect to inputs";
      else { const e = from.side === "out" ? { from: [from.nodeId, from.port] as [string, string], to: [n, port] as [string, string] } : { from: [n, port] as [string, string], to: [from.nodeId, from.port] as [string, string] }; why = connectProblem(pr.current.graph, pr.current.registry, e); }
      reasons.set(h, why); h.setAttribute("data-conn", why ? "no" : "ok");
    });
    const move = (ev: PointerEvent) => { const h = (document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null)?.closest?.(".react-flow__handle"); const why = h ? reasons.get(h) : null; setConnReason(why ? { x: ev.clientX, y: ev.clientY, text: `つなげません / Cannot connect: ${why}` } : null); };
    window.addEventListener("pointermove", move);
    return () => { window.removeEventListener("pointermove", move); setConnReason(null); root.querySelectorAll(".react-flow__handle[data-conn]").forEach((h) => h.removeAttribute("data-conn")); };
  }, [connecting]);
  // Pick up a connected input's line (Blender style): press on the input dot, the line comes off and follows the pointer;
  // drop on another input dot to move it there, on empty space to delete it, Esc to put it back. One Undo step.
  const box = useRef<HTMLDivElement>(null);
  /** Middle button drag pans the view (Adobe style). Done here, on the pointer events, so it works the same wherever the wheel button is pressed (on a node, a line, empty space) and does not depend on how the host turns mouse buttons into events. */
  const midPan = (e: React.PointerEvent) => {
    const vp = inst.current?.getViewport(); if (!vp) return;
    e.preventDefault(); e.stopPropagation(); auto.current = false; setMidDown(true);
    const x0 = e.clientX, y0 = e.clientY;
    const mv = (ev: PointerEvent) => { if (!(ev.buttons & 4)) { up(); return; } /* the release was missed (outside the window): stop */ inst.current?.setViewport({ x: vp.x + ev.clientX - x0, y: vp.y + ev.clientY - y0, zoom: vp.zoom }); };
    function up() { setMidDown(false); window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); }
    window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
  };
  const startPick = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    const h = (e.target as HTMLElement).closest?.(".react-flow__handle.target") as HTMLElement | null; if (!h) return;
    const nodeId = h.getAttribute("data-nodeid"), port = h.getAttribute("data-handleid"); if (!nodeId || !port) return;
    const old = pr.current.graph.edges.find((x) => x.to[0] === nodeId && x.to[1] === port); if (!old) return;
    e.stopPropagation(); e.preventDefault();
    const id = `${old.from[0]}:${old.from[1]}->${old.to[0]}:${old.to[1]}`;
    setPick({ id, from: old.from, x: e.clientX, y: e.clientY });
    const move = (ev: PointerEvent) => setPick((c) => (c ? { ...c, x: ev.clientX, y: ev.clientY } : c));
    const done = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("keydown", key, true); setPick(null); };
    const key = (ev: KeyboardEvent) => { if (ev.key === "Escape") { ev.stopPropagation(); done(); } };
    const up = (ev: PointerEvent) => {
      done();
      const { history, graph, registry, onChange, onNotice } = pr.current;
      // the nearest input dot within the snap radius
      let best: { n: string; p: string; d: number } | null = null;
      document.querySelectorAll<HTMLElement>(".react-flow__handle.target").forEach((el) => { const r = el.getBoundingClientRect(); if (r.width === 0) return; const d = Math.hypot(ev.clientX - (r.x + r.width / 2), ev.clientY - (r.y + r.height / 2)); const n = el.getAttribute("data-nodeid"), p = el.getAttribute("data-handleid"); if (n && p && d <= layoutPx.connectRadius && (!best || d < best.d)) best = { n, p, d }; });
      const tgt = best as { n: string; p: string } | null;
      if (tgt) {
        if (tgt.n === old.to[0] && tgt.p === old.to[1]) return; // put back where it was
        const ne = { from: old.from, to: [tgt.n, tgt.p] as [string, string] };
        const problem = connectProblem(graph, registry, ne); if (problem) { onNotice?.(problem); return; }
        history.batch("reconnect", () => { history.disconnect(old); history.connect(ne); }); onChange(); return;
      }
      const under = document.elementFromPoint(ev.clientX, ev.clientY);
      if (under?.classList.contains("react-flow__pane")) { history.disconnect(old); onChange(); }
    };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("keydown", key, true);
  };
  const pickPath = (() => {
    if (!pick || !box.current) return null;
    const src = box.current.querySelector<HTMLElement>(`.react-flow__node[data-id="${CSS.escape(pick.from[0])}"] .react-flow__handle.source[data-handleid="${CSS.escape(pick.from[1])}"]`); if (!src) return null;
    const b = box.current.getBoundingClientRect(), r = src.getBoundingClientRect();
    const sx = r.x + r.width / 2 - b.x, sy = r.y + r.height / 2 - b.y, ex = pick.x - b.x, ey = pick.y - b.y; const k = Math.max(40, Math.abs(ex - sx) / 2);
    return `M ${sx} ${sy} C ${sx + k} ${sy}, ${ex - k} ${ey}, ${ex} ${ey}`;
  })();
  // A line released on empty space opens the add menu, listing only nodes that fit the dragged port (Unreal style).
  const connectFrom = useRef<AddFrom | null>(null);
  const onConnectStart = useCallback((_: unknown, p: { nodeId: string | null; handleId: string | null; handleType: string | null }) => { setConnecting(true); connectFrom.current = p.nodeId && p.handleId ? { nodeId: p.nodeId, port: p.handleId, side: p.handleType === "target" ? "in" : "out" } : null; }, []);
  const onConnectEnd = useCallback((e: MouseEvent | TouchEvent, st: { isValid: boolean | null }) => {
    setConnecting(false); const from = connectFrom.current; connectFrom.current = null; if (!from || st.isValid) return;
    const t = e.target as HTMLElement | null;
    if (!t?.classList?.contains("react-flow__pane")) { pr.current.onNotice?.("線は、出力の丸から入力の丸へつなぎます / Connect an output dot to an input dot"); return; }
    const pt = "changedTouches" in e ? e.changedTouches[0] : e; const r = (t.closest(".react-flow") as HTMLElement | null)?.getBoundingClientRect(); if (!r) return;
    const w = inst.current?.screenToFlowPosition({ x: pt.clientX, y: pt.clientY }); if (w) pr.current.onAddRequest?.(w, { x: pt.clientX - r.left, y: pt.clientY - r.top }, from);
  }, []);
  const onConnect = useCallback((c: Connection) => {
    if (!c.source || !c.target || !c.sourceHandle || !c.targetHandle) return;
    if (pr.current.history.connect({ from: [c.source, c.sourceHandle], to: [c.target, c.targetHandle] })) pr.current.onChange();
    else pr.current.onNotice?.(connectProblem(pr.current.graph, pr.current.registry, { from: [c.source, c.sourceHandle], to: [c.target, c.targetHandle] }) ?? "つなげません / Cannot connect");
  }, []);
  // All deletions are done by us through history; React Flow is told not to delete anything itself (one Delete = what the history records).
  const onBeforeDelete = useCallback(async ({ nodes: ns, edges: es }: { nodes: Node[]; edges: Edge[] }) => {
    const { history, onChange } = pr.current; const gone = new Set(ns.map((n) => n.id));
    history.batch("delete", () => {
      for (const e of es) { const d = edgeById.current.get(e.id); if (d && !gone.has(d.from[0]) && !gone.has(d.to[0])) history.disconnect(d); }
      for (const n of ns) if (!n.id.startsWith("frame:")) history.removeNode(n.id);
    });
    setSelEdges(new Set()); onChange(); return false;
  }, []);

  const dv = p.initialView ?? { x: 40, y: 40, zoom: 1 };
  return (
    <div ref={box} className="nb-canvas" data-veil={veil ? "1" : undefined} data-cursor={pick ? "grabbing" : midDown ? "grabbing" : spaceDown ? "grab" : connecting ? "crosshair" : marquee ? "crosshair" : ""} onPointerDown={(e) => { if (e.button === 0 && (e.target as HTMLElement).classList?.contains("react-flow__pane") && !spaceDown) { setMarquee(true); const up = () => { setMarquee(false); window.removeEventListener("pointerup", up); }; window.addEventListener("pointerup", up); } if (e.button === 1) { setMidDown(true); const up = () => { setMidDown(false); window.removeEventListener("pointerup", up); }; window.addEventListener("pointerup", up); } }} onPointerDownCapture={(e) => { if (e.button === 1 && !placingRef.current && !(e.target as HTMLElement).closest?.("button, input, select")) { midPan(e); return; } if (placingRef.current) { if ((e.target as HTMLElement).closest("button")) return; e.stopPropagation(); e.preventDefault(); if (e.button === 0) placeAt(e.clientX, e.clientY); else if (e.button === 2) pr.current.onPlaceCancel?.(); return; } startPick(e); }} onContextMenuCapture={(e) => { if (placingRef.current) { e.stopPropagation(); e.preventDefault(); } }} onPointerMove={(e) => { if (!placingRef.current) return; const r = e.currentTarget.getBoundingClientRect(); setGhost({ x: e.clientX - r.left, y: e.clientY - r.top }); const id = edgeAt(e.clientX, e.clientY); setHoverEdge((c) => (c === id ? c : id)); }} style={{ position: "relative", width: p.width, height: p.height }} data-testid="node-canvas"
      onDragOver={(e) => { if (e.dataTransfer.types.includes("application/x-nodebase-type") || e.dataTransfer.types.includes("application/x-nodebase-patch")) { e.preventDefault(); e.dataTransfer.dropEffect = "copy"; } }}
      onDrop={(e) => { const patch = e.dataTransfer.getData("application/x-nodebase-patch"); if (patch) { e.preventDefault(); const w = inst.current?.screenToFlowPosition({ x: e.clientX, y: e.clientY }); if (w) pr.current.onDropPatch?.(patch, [Math.round(w.x), Math.round(w.y)]); return; }
        const type = e.dataTransfer.getData("application/x-nodebase-type"); if (!type) return; e.preventDefault();
        const rect = (e.currentTarget as HTMLElement).getBoundingClientRect(); if (pr.current.onPlaceStart) { pr.current.onPlaceStart({ type, screen: { x: e.clientX - rect.left, y: e.clientY - rect.top } }); return; } // two steps: a dashed node first, placed by a click / Enter
        const w = inst.current?.screenToFlowPosition({ x: e.clientX, y: e.clientY }); if (!w) return; const { graph, registry, history, onChange } = pr.current;
        const def = registry.nodeTypes.get(type); const params = def ? Object.fromEntries(def.params.map((q) => [q.name, q.default])) : {};
        history.addNode({ id: nextId(graph, type), type, pos: freePos(graph, w.x, w.y), params }); onChange(); }}
      onDoubleClick={(e) => { if (!(e.target as HTMLElement).classList.contains("react-flow__pane")) return; const r = e.currentTarget.getBoundingClientRect();
        const w = inst.current?.screenToFlowPosition({ x: e.clientX, y: e.clientY }); if (w) p.onAddRequest?.(w, { x: e.clientX - r.left, y: e.clientY - r.top }); }}>
      <style>{`.nb-canvas[data-veil="1"] .react-flow__viewport{opacity:0}.react-flow__attribution{font-size:var(--nb-font-small)} /* cursors (Figma / Blender): arrow on empty space and nodes, crosshair on ports and while drawing a line, grab with Space or the middle button, grabbing while dragging */ .nb-canvas .react-flow__pane,.nb-canvas .react-flow__pane.draggable,.nb-canvas .react-flow__pane.selection,.nb-canvas .react-flow__node.draggable,.nb-canvas .react-flow__node{cursor:default}.nb-canvas .react-flow__node.dragging{cursor:move}.nb-canvas .react-flow__pane.dragging{cursor:grabbing}.nb-canvas .react-flow__minimap{cursor:grab}.nb-canvas .react-flow__handle{cursor:crosshair}.nb-canvas .react-flow__edge{cursor:pointer}.nb-canvas[data-cursor=grab] .react-flow__pane,.nb-canvas[data-cursor=grab] .react-flow__node{cursor:grab}.nb-canvas[data-cursor=grabbing],.nb-canvas[data-cursor=grabbing] *{cursor:grabbing!important}.nb-canvas[data-cursor=crosshair],.nb-canvas[data-cursor=crosshair] *{cursor:crosshair!important}.nb-canvas[data-cursor=crosshair] .react-flow__handle.connectingto:not(.valid){cursor:not-allowed!important}.react-flow__handle[data-conn=ok]{box-shadow:0 0 0 var(--nb-space-1) var(--nb-accent)}.react-flow__handle[data-conn=no]{opacity:.3} .nb-node .react-flow__handle::after{content:"";position:absolute;left:50%;top:50%;width:${layoutPx.portHit}px;height:${layoutPx.portHit}px;transform:translate(-50%,-50%);border-radius:50%} /* the port looks small but its clickable area is large */ .react-flow__attribution{background:var(--nb-panel)!important;opacity:.9}.react-flow__attribution a{color:var(--nb-fg)!important}.react-flow__edge.selected .react-flow__edge-path{stroke:var(--nb-fg)!important;stroke-width:3.5}.react-flow__edge-interaction{stroke-width:20}.react-flow__handle.connectingto.valid{box-shadow:0 0 0 var(--nb-space-1) var(--nb-accent);transform:scale(1.35)}.react-flow__handle.connectingto:not(.valid){box-shadow:0 0 0 var(--nb-space-1) var(--nb-warn)}`}</style>
      {p.showControls !== false && <div style={{ position: "absolute", right: 10, top: 10, zIndex: 5, display: "flex", gap: 6 }}>
      <span onContextMenu={(e) => showContextMenu(e, commandItems(["canvas.focus1", "canvas.focus2", "canvas.focus3", null, "canvas.focus"]), tr("近くだけ表示", "Show near"))} style={{ display: "inline-flex" }}><IconButton testId="focus-toggle" icon="◎" pressed={prefs.focus > 0} label={prefs.focus ? tr(`選んだノードの ${prefs.focus} つ先までだけ表示（右クリックで距離）`, `Showing ${prefs.focus} hop${prefs.focus > 1 ? "s" : ""} around the selection (right-click: distance)`) : tr("選んだノードの近くだけ表示（右クリックで距離）", "Show only near the selection (right-click: distance)")} onClick={() => setViewPrefs({ focus: getViewPrefs().focus ? 0 : 2 })} /></span>
      <button data-testid="minimap-toggle" aria-pressed={mini} onClick={toggleMini} title={tr("ミニマップの表示・非表示 (Shift+M)", "Show or hide the minimap (Shift+M)")} style={{ padding: "var(--nb-space-1) var(--nb-space-3)", background: "var(--nb-panel)", color: mini ? "var(--nb-accent)" : "var(--nb-fg)", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: 6, cursor: "pointer" }}>▣</button>
      <button onClick={() => { auto.current = true; inst.current?.fitView(FIT); }} title="全体表示 / Fit" style={{ padding: "var(--nb-space-1) var(--nb-space-3)", background: "var(--nb-panel)", color: "var(--nb-fg)", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: 6, cursor: "pointer" }}>{tr("⤢ 全体表示", "⤢ Fit")}</button>
      
      </div>}
      {pickPath && <svg aria-hidden data-testid="picked-wire" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none", zIndex: 5 }}><path d={pickPath} fill="none" stroke="var(--nb-accent)" strokeWidth={2} /></svg>}
      {p.placing && ghost && <div data-testid="placing-ghost" aria-hidden style={{ position: "absolute", left: ghost.x, top: ghost.y, width: layoutPx.ghostW, height: layoutPx.ghostH, transform: `translate(-50%, -50%) scale(${zoom})`, border: "var(--nb-border-w) dashed var(--nb-accent)", borderRadius: "var(--nb-radius-lg)", background: "var(--nb-node)", opacity: 0.8, color: "var(--nb-fg)", display: "grid", placeItems: "center", fontSize: "var(--nb-font-3)", pointerEvents: "none", zIndex: 6 }}>{p.placing.type.split(".").pop()}</div>}
      {connReason && <div role="status" data-testid="connect-reason" style={{ position: "fixed", left: connReason.x + 14, top: connReason.y + 14, zIndex: 60, padding: "var(--nb-space-1) var(--nb-space-3)", background: "var(--nb-panel)", color: "var(--nb-fg)", border: "var(--nb-border-w) solid var(--nb-warn)", borderRadius: "var(--nb-radius-sm)", fontSize: "var(--nb-font-3)", pointerEvents: "none" }}>{connReason.text}</div>}
      <ReactFlow onNodeDoubleClick={(_, n) => { const t = pr.current.graph.nodes.find((x) => x.id === n.id)?.type; if (t?.startsWith(GROUP_PREFIX)) pr.current.onEnterGroup?.(n.id); }} connectionRadius={layoutPx.connectRadius} nodes={shownNodes} edges={edges} nodeTypes={nodeTypes} width={p.width} height={p.height}
        onInit={(i) => { inst.current = i; if (auto.current) requestAnimationFrame(() => i.fitView(FIT)); }}
        onNodeContextMenu={(e, n) => { e.preventDefault(); const w = inst.current?.screenToFlowPosition({ x: e.clientX, y: e.clientY }); p.onContextRequest?.({ kind: "node", id: n.id }, w ?? { x: 0, y: 0 }, { x: e.clientX, y: e.clientY }); }}
        onEdgeContextMenu={(e, ed) => { e.preventDefault(); const w = inst.current?.screenToFlowPosition({ x: e.clientX, y: e.clientY }); p.onContextRequest?.({ kind: "edge", id: ed.id }, w ?? { x: 0, y: 0 }, { x: e.clientX, y: e.clientY }); }}
        onSelectionContextMenu={(e, ns) => { e.preventDefault(); const w = inst.current?.screenToFlowPosition({ x: e.clientX, y: e.clientY }); if (ns[0]) p.onContextRequest?.({ kind: "node", id: ns[0].id }, w ?? { x: 0, y: 0 }, { x: e.clientX, y: e.clientY }); }}
        onPaneContextMenu={(e) => { e.preventDefault(); const ev = e as unknown as MouseEvent; const w = inst.current?.screenToFlowPosition({ x: ev.clientX, y: ev.clientY }); p.onContextRequest?.({ kind: "pane" }, w ?? { x: 0, y: 0 }, { x: ev.clientX, y: ev.clientY }); }}
        onNodesChange={onNodesChange} onNodeDragStart={dragStart} onSelectionDragStart={dragStart} onSelectionDragStop={dragEnd} onNodeDragStop={onNodeDragStop} onEdgesChange={onEdgesChange} onConnect={onConnect} onConnectStart={onConnectStart as never} onConnectEnd={onConnectEnd as never} isValidConnection={(c) => !!(c.source && c.target && c.sourceHandle && c.targetHandle) && connectProblem(pr.current.graph, pr.current.registry, { from: [c.source, c.sourceHandle], to: [c.target, c.targetHandle] }) === null} onBeforeDelete={onBeforeDelete}
        snapToGrid={prefs.snap !== shiftDown} snapGrid={[prefs.gridSize, prefs.gridSize]} deleteKeyCode={["Backspace", "Delete"]} panActivationKeyCode="Space" selectionOnDrag selectionMode={altDown ? SelectionMode.Full : SelectionMode.Partial} panOnDrag={[1]} multiSelectionKeyCode="Shift" zoomOnDoubleClick={false}
        defaultViewport={dv} fitView={!p.initialView} fitViewOptions={FIT} minZoom={0.1} maxZoom={4}
        onMoveStart={(e) => { if (e) auto.current = false; }} onMove={(_, v) => { setZoom(Math.round(v.zoom * 20) / 20); p.onViewChange?.({ x: v.x, y: v.y, zoom: v.zoom }); }} onMoveEnd={(_, v) => p.onViewChange?.({ x: v.x, y: v.y, zoom: v.zoom })}
        onlyRenderVisibleElements nodesConnectable elementsSelectable
        colorMode={p.colorMode ?? "dark"} style={{ background: "var(--nb-bg)" }}>
        {prefs.grid && <Background variant={BackgroundVariant.Dots} gap={visibleGap(prefs.gridSize, zoom)} size={1.6} color="var(--nb-muted)" />}
        {mini && <MiniMap pannable zoomable position="bottom-right" style={{ width: 140, height: 90, background: "var(--nb-panel)", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: 6 }} maskColor="rgba(0,0,0,0.35)" nodeColor={() => portColor.number} ariaLabel="Minimap" />}
      </ReactFlow>
    </div>
  );
}
