import { nodeSize, type UiNode } from "./layout";
export type Selection = ReadonlySet<string>;
export interface Rect { x: number; y: number; w: number; h: number }
export const clear = (): Selection => new Set();
export function select(sel: Selection, id: string, opts: { add?: boolean } = {}): Selection {
  if (opts.add) { const s = new Set(sel); if (s.has(id)) s.delete(id); else s.add(id); return s; }
  return new Set([id]);
}
/** Illustrator-style marquee: nodes whose box intersects the rectangle. */
export function marquee(sel: Selection, nodes: UiNode[], rect: Rect, opts: { add?: boolean } = {}): Selection {
  const s = new Set(opts.add ? sel : []);
  const r = { x0: Math.min(rect.x, rect.x + rect.w), y0: Math.min(rect.y, rect.y + rect.h), x1: Math.max(rect.x, rect.x + rect.w), y1: Math.max(rect.y, rect.y + rect.h) };
  for (const n of nodes) {
    const { w, h } = nodeSize(n);
    if (n.pos[0] <= r.x1 && n.pos[0] + w >= r.x0 && n.pos[1] <= r.y1 && n.pos[1] + h >= r.y0) s.add(n.id);
  }
  return s;
}
