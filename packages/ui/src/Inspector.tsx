import { useState } from "react";
import type { Graph, Registry } from "../../core/src";
import type { History } from "./NodeCanvas";

/** Numeric values are click-to-edit (Akira's UI rule). */
function NumberField({ value, onCommit }: { value: number; onCommit(v: number): void }) {
  const [editing, setEditing] = useState(false); const [text, setText] = useState(String(value));
  if (!editing) return <button onClick={() => { setText(String(value)); setEditing(true); }} style={{ color: "var(--nb-accent)", background: "none", border: "none", cursor: "text", font: "inherit" }}>{value}</button>;
  const commit = () => { const v = Number(text); if (Number.isFinite(v)) onCommit(v); setEditing(false); };
  return <input autoFocus value={text} onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === "Enter") commit(); if (e.key === "Escape") setEditing(false); }} style={{ width: 80 }} />;
}

export function Inspector({ graph, registry, history, selectedId, onChange }: { graph: Graph; registry: Registry; history: History; selectedId?: string; onChange(): void }) {
  const node = graph.nodes.find((n) => n.id === selectedId);
  if (!node) return <div style={{ padding: 12, color: "var(--nb-muted)" }}>ノードを選ぶとパラメータが出ます / Select a node</div>;
  const def = registry.nodeTypes.get(node.type);
  return (
    <div style={{ padding: 12, color: "var(--nb-fg)" }}>
      <div style={{ fontWeight: 700, marginBottom: 8 }}>{node.type} <span style={{ color: "var(--nb-muted)" }}>{node.id}</span></div>
      {!def && <div style={{ color: "var(--nb-warn)" }}>未登録のノード種類（プラグインが無い）/ Missing plugin</div>}
      {def?.params.map((pd) => { const v = node.params[pd.name] ?? pd.default;
        return <div key={pd.name} style={{ display: "flex", justifyContent: "space-between", padding: "4px 0" }}>
          <span>{pd.name}{pd.unit ? ` (${pd.unit})` : ""}</span>
          {typeof v === "number" ? <NumberField value={v} onCommit={(x) => { history.setParam(node.id, pd.name, x); onChange(); }} /> : <span>{String(v)}</span>}
          <button title="既定値に戻す / reset" onClick={() => { history.setParam(node.id, pd.name, pd.default); onChange(); }} style={{ background: "none", border: "none", color: "var(--nb-muted)", cursor: "pointer" }}>↺</button>
        </div>; })}
    </div>
  );
}
