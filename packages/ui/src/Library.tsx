import { useMemo, useState } from "react";
import type { Graph, Registry } from "../../core/src";
import type { History } from "./NodeCanvas";
import { nextId, freePos } from "./AddNodeMenu";

/** Left panel: searchable list of every node type (plugins add to it). Click to add to the canvas. */
export function Library({ graph, registry, history, onChange }: { graph: Graph; registry: Registry; history: History; onChange(): void }) {
  const [q, setQ] = useState("");
  const groups = (graph.groups as { id: string }[]).map((g) => `group:${g.id}`);
  const types = useMemo(() => [...registry.nodeTypes.keys(), ...groups].sort().filter((t) => t.toLowerCase().includes(q.toLowerCase())), [registry, q, groups.join()]);
  const byPlugin = new Map<string, string[]>();
  for (const t of types) { const k = t.includes(":") ? "group" : t.split(".")[0]; (byPlugin.get(k) ?? byPlugin.set(k, []).get(k)!).push(t); }
  const add = (type: string) => {
    const def = registry.nodeTypes.get(type);
    const params = def ? Object.fromEntries(def.params.map((p) => [p.name, p.default])) : {};
    history.addNode({ id: nextId(graph, type), type, pos: freePos(graph, 60, 60), params }); onChange();
  };
  return (
    <div data-testid="library" style={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0 }}>
      <div style={{ padding: "10px 12px", fontWeight: 700, color: "var(--nb-fg)" }}>ノード / Nodes</div>
      <input placeholder="種類を検索 / Filter" value={q} onChange={(e) => setQ(e.target.value)} style={{ margin: "0 12px 8px", padding: 6, borderRadius: 6, border: "1px solid var(--nb-line)", background: "var(--nb-bg)", color: "var(--nb-fg)" }} />
      <div style={{ overflow: "auto", flex: 1 }}>
        {[...byPlugin].map(([k, list]) => <div key={k}>
          <div style={{ padding: "6px 12px", fontSize: 11, textTransform: "uppercase", color: "var(--nb-muted)" }}>{k}</div>
          {list.map((t) => <button key={t} draggable onDragStart={(e) => { e.dataTransfer.setData("application/x-nodebase-type", t); e.dataTransfer.effectAllowed = "copy"; }} onClick={() => add(t)} title={`${t} を追加（クリック）／キャンバスへドラッグ / click to add, drag onto the canvas`} style={{ display: "block", width: "100%", textAlign: "left", padding: "5px 12px", background: "none", border: "none", color: "var(--nb-fg)", cursor: "pointer" }}>{t.split(/[.:]/).slice(1).join(".") || t}</button>)}
        </div>)}
      </div>
    </div>
  );
}
