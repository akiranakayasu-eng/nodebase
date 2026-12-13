// Auto layout: left-to-right along the connections (inputs on the left, outputs on the right, few crossings).
// Uses dagre (MIT, @dagrejs/dagre): a small, well-known layered-graph layout. 自動整理: つながりに沿って左から右へ。
import dagre from "@dagrejs/dagre";

export interface LayoutNode { id: string; w: number; h: number; x: number; y: number }
/** New top-left positions for `nodes`, laid out along `edges` (only edges between these nodes count). The block keeps its top-left corner where it was. `grid` > 0 rounds positions to the grid. */
export function autoLayout(nodes: LayoutNode[], edges: { from: string; to: string }[], grid = 0): Map<string, [number, number]> {
  const out = new Map<string, [number, number]>(); if (!nodes.length) return out;
  const g = new dagre.graphlib.Graph(); g.setGraph({ rankdir: "LR", nodesep: 40, ranksep: 90, marginx: 0, marginy: 0 }); g.setDefaultEdgeLabel(() => ({}));
  const ids = new Set(nodes.map((n) => n.id));
  for (const n of nodes) g.setNode(n.id, { width: n.w, height: n.h });
  for (const e of edges) if (ids.has(e.from) && ids.has(e.to) && e.from !== e.to) g.setEdge(e.from, e.to);
  dagre.layout(g);
  const x0 = Math.min(...nodes.map((n) => n.x)), y0 = Math.min(...nodes.map((n) => n.y));
  const pos = nodes.map((n) => { const p = g.node(n.id); return { id: n.id, x: p.x - n.w / 2, y: p.y - n.h / 2 }; });
  const mx = Math.min(...pos.map((p) => p.x)), my = Math.min(...pos.map((p) => p.y));
  const snap = (v: number) => (grid > 0 ? Math.round(v / grid) * grid : Math.round(v));
  for (const p of pos) out.set(p.id, [snap(p.x - mx + x0), snap(p.y - my + y0)]);
  return out;
}
