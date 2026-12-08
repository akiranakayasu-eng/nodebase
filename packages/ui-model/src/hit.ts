import { inputPos, nodeSize, outputPos, PORT_R, type UiNode } from "./layout";
import type { Point } from "./viewport";

/** Topmost node (later in the array wins). */
export function hitNode(nodes: UiNode[], p: Point): UiNode | undefined {
  for (let i = nodes.length - 1; i >= 0; i--) {
    const n = nodes[i]; const { w, h } = nodeSize(n);
    if (p.x >= n.pos[0] && p.x <= n.pos[0] + w && p.y >= n.pos[1] && p.y <= n.pos[1] + h) return n;
  }
  return undefined;
}
export interface PortHit { nodeId: string; side: "in" | "out"; index: number }
export function hitPort(nodes: UiNode[], p: Point, radius = PORT_R): PortHit | undefined {
  for (let k = nodes.length - 1; k >= 0; k--) {
    const n = nodes[k];
    for (let i = 0; i < n.inputs.length; i++) { const q = inputPos(n, i); if (Math.hypot(p.x - q.x, p.y - q.y) <= radius) return { nodeId: n.id, side: "in", index: i }; }
    for (let i = 0; i < n.outputs.length; i++) { const q = outputPos(n, i); if (Math.hypot(p.x - q.x, p.y - q.y) <= radius) return { nodeId: n.id, side: "out", index: i }; }
  }
  return undefined;
}
/** Cubic Bezier used to draw an edge from an output (a) to an input (b). */
export function edgeCurve(a: Point, b: Point): [Point, Point, Point, Point] {
  const dx = Math.max(40, Math.abs(b.x - a.x) / 2);
  return [a, { x: a.x + dx, y: a.y }, { x: b.x - dx, y: b.y }, b];
}
export function distanceToCurve(c: [Point, Point, Point, Point], p: Point, steps = 32): number {
  let best = Infinity; let prev = c[0];
  for (let i = 1; i <= steps; i++) {
    const t = i / steps, u = 1 - t;
    const q = { x: u * u * u * c[0].x + 3 * u * u * t * c[1].x + 3 * u * t * t * c[2].x + t * t * t * c[3].x,
                y: u * u * u * c[0].y + 3 * u * u * t * c[1].y + 3 * u * t * t * c[2].y + t * t * t * c[3].y };
    best = Math.min(best, distSeg(p, prev, q)); prev = q;
  }
  return best;
}
function distSeg(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x, dy = b.y - a.y; const l2 = dx * dx + dy * dy;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}
export interface UiEdge { from: [string, number]; to: [string, number] }
export function hitEdge(nodes: UiNode[], edges: UiEdge[], p: Point, tolerance = 6): UiEdge | undefined {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  for (let i = edges.length - 1; i >= 0; i--) {
    const e = edges[i]; const a = byId.get(e.from[0]); const b = byId.get(e.to[0]); if (!a || !b) continue;
    if (distanceToCurve(edgeCurve(outputPos(a, e.from[1]), inputPos(b, e.to[1])), p) <= tolerance) return e;
  }
  return undefined;
}
