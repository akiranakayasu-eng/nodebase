import { useEffect, useMemo, useRef, useState } from "react";
import type { Graph, Registry } from "../../core/src";
import type { History } from "./NodeCanvas";

/** A position near (x, y) where a new node does not sit on top of an existing one (node boxes are about 200 x 210 at most). */
export function freePos(graph: Graph, x: number, y: number): [number, number] {
  const hit = (px: number, py: number) => graph.nodes.some((n) => Math.abs(n.pos[0] - px) < 200 && Math.abs(n.pos[1] - py) < 210);
  // nearest free spot first (all directions), so the node stays where the user is looking
  const cand: [number, number][] = []; for (let i = -12; i <= 12; i++) for (let j = -12; j <= 12; j++) cand.push([i * 50, j * 50]);
  cand.sort((p, q) => Math.hypot(p[0], p[1]) - Math.hypot(q[0], q[1]));
  for (const [dx, dy] of cand) if (!hit(x + dx, y + dy)) return [x + dx, y + dy];
  return [x, y];
}
export function nextId(graph: Graph, type: string): string {
  const base = type.split(".").pop() ?? "node";
  let i = 1; while (graph.nodes.some((n) => n.id === `${base}${i}`)) i++;
  return `${base}${i}`;
}

/** Search box listing every registered node type (plugins add to this list). */
export function AddNodeMenu({ graph, registry, history, at, screen, onClose, onChange }: {
  graph: Graph; registry: Registry; history: History; at: { x: number; y: number }; screen: { x: number; y: number }; onClose(): void; onChange(): void;
}) {
  const [q, setQ] = useState("");
  const types = useMemo(() => [...registry.nodeTypes.keys(), ...(graph.groups as { id: string }[]).map((g) => `group:${g.id}`)].sort().filter((t) => t.toLowerCase().includes(q.toLowerCase())), [registry, q]);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { const d = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node)) onClose(); }; document.addEventListener("pointerdown", d, true); return () => document.removeEventListener("pointerdown", d, true); }, [onClose]);
  const add = (type: string) => {
    const def = registry.nodeTypes.get(type);
    const params = def ? Object.fromEntries(def.params.map((p) => [p.name, p.default])) : {};
    history.addNode({ id: nextId(graph, type), type, pos: freePos(graph, at.x, at.y), params });
    onChange(); onClose();
  };
  return (
    <div ref={box} role="dialog" aria-label="ノードを追加 / Add node" style={{ position: "absolute", left: screen.x, top: screen.y + 44, width: 260, maxHeight: 320, overflow: "auto", background: "var(--nb-panel)", color: "var(--nb-fg)", border: "1px solid var(--nb-line)", borderRadius: 8, zIndex: 10 }}>
      <input autoFocus placeholder="検索 / Search" value={q} onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Escape") onClose(); if (e.key === "Enter" && types[0]) add(types[0]); }}
        style={{ width: "100%", boxSizing: "border-box", padding: 8, background: "var(--nb-bg)", color: "var(--nb-fg)", border: "none", borderBottom: "1px solid var(--nb-line)" }} />
      {types.map((t) => <button key={t} onClick={() => add(t)} style={{ display: "block", width: "100%", textAlign: "left", padding: "6px 10px", background: "none", border: "none", color: "var(--nb-fg)", cursor: "pointer" }}>{t}</button>)}
      {types.length === 0 && <div style={{ padding: 10, color: "var(--nb-muted)" }}>なし / none</div>}
    </div>
  );
}
