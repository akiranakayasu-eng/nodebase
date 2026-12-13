// Copy / paste / duplicate of a node selection. The copy keeps the lines between the copied nodes; every pasted node gets a fresh id.
import type { Graph, NodeData, EdgeData } from "../../core/src";
import type { History } from "./NodeCanvas";
import { nextId, freePos } from "./AddNodeMenu";

export interface Clip { nodes: NodeData[]; edges: EdgeData[] }
let held: Clip | null = null;

/** Take a copy of the selected nodes and the lines among them (plain data; groups are referenced by id). */
export function copySelection(graph: Graph, ids: Iterable<string>): Clip | null {
  const set = new Set(ids); const nodes = graph.nodes.filter((n) => set.has(n.id)); if (!nodes.length) return null;
  const clip: Clip = { nodes: JSON.parse(JSON.stringify(nodes)), edges: JSON.parse(JSON.stringify(graph.edges.filter((e) => set.has(e.from[0]) && set.has(e.to[0])))) };
  held = clip; return clip;
}
export const hasClip = () => held !== null;

/** Paste the held copy (or `clip`) as ONE undo step. Returns the new node ids (to select them). */
export function pasteClip(graph: Graph, history: History, clip: Clip | null = held, offset: [number, number] = [40, 40]): string[] {
  if (!clip || !clip.nodes.length) return [];
  const map = new Map<string, string>(); const made: string[] = [];
  history.batch("paste", () => {
    for (const n of clip.nodes) {
      const id = nextId(graph, n.type); map.set(n.id, id); made.push(id);
      history.addNode({ ...JSON.parse(JSON.stringify(n)), id, pos: [n.pos[0] + offset[0], n.pos[1] + offset[1]] as [number, number] });
    }
    for (const e of clip.edges) { const a = map.get(e.from[0]), b = map.get(e.to[0]); if (a && b) history.connect({ from: [a, e.from[1]], to: [b, e.to[1]] }); }
  });
  return made;
}

/** Duplicate the selection in place (Ctrl+D): copy + paste with an offset, without touching the held copy. */
export function duplicateSelection(graph: Graph, history: History, ids: Iterable<string>): string[] {
  const keep = held; const clip = copySelection(graph, ids); held = keep;
  return pasteClip(graph, history, clip, [40, 40]);
}
