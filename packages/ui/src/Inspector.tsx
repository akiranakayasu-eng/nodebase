import { tr, useLang } from "./i18n";
import { useState } from "react";
import { GROUP_PREFIX, type Graph, type GroupDef, type Registry } from "../../core/src";
import type { History } from "./NodeCanvas";

/** Numeric values are click-to-edit (Akira's UI rule). */
function NumberField({ value, onCommit }: { value: number; onCommit(v: number): void }) {
  const [editing, setEditing] = useState(false); const [text, setText] = useState(String(value));
  if (!editing) return <button onClick={() => { setText(String(value)); setEditing(true); }} style={{ color: "var(--nb-accent)", background: "none", border: "none", cursor: "text", font: "inherit" }}>{value}</button>;
  const commit = () => { const v = Number(text); if (text.trim() !== "" && Number.isFinite(v)) onCommit(v); setEditing(false); };
  return <input autoFocus value={text} onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === "Enter") commit(); if (e.key === "Escape") setEditing(false); }} style={{ width: 80 }} />;
}

export function Inspector({ graph, registry, history, selectedId, onChange, getTime }: { getTime?(): number; graph: Graph; registry: Registry; history: History; selectedId?: string; onChange(): void }) {
  useLang();
  const node = graph.nodes.find((n) => n.id === selectedId);
  if (!node) return <div style={{ padding: 12, color: "var(--nb-muted)" }}>ノードを選ぶとパラメータが出ます / Select a node</div>;
  const def = registry.nodeTypes.get(node.type);
  const group = node.type.startsWith(GROUP_PREFIX) ? (graph.groups as GroupDef[]).find((g) => g.id === node.type.slice(GROUP_PREFIX.length)) : undefined;
  return (
    <div style={{ padding: 12, color: "var(--nb-fg)" }}>
      <div style={{ fontWeight: 700, marginBottom: 8 }}>{node.type} <span style={{ color: "var(--nb-muted)" }}>{node.id}</span></div>
      {group && <div style={{ color: "var(--nb-muted)", marginBottom: 6 }}>{tr(`グループ「${group.id}」のインスタンス。内側のノードのパラメータをこのインスタンスだけ上書きできます`, "Group instance: override inner parameters for this copy only")}</div>}
      {group && group.nodes.flatMap((inner) => {
        const idef = registry.nodeTypes.get(inner.type);
        return (idef?.params ?? []).filter((pd) => typeof (inner.params[pd.name] ?? pd.default) === "number").map((pd) => {
          const key = `${inner.id}.${pd.name}`; const v = (node.params[key] ?? inner.params[pd.name] ?? pd.default) as number;
          return <div key={key} style={{ display: "flex", justifyContent: "space-between", padding: "4px 0" }}>
            <span>{inner.id}.{pd.name}{key in node.params ? " ●" : ""}</span>
            <NumberField value={v} onCommit={(x) => { history.setParam(node.id, key, x); onChange(); }} />
            <button title="グループの値に戻す / reset to group value" onClick={() => { history.clearParam(node.id, key); onChange(); }} style={{ background: "none", border: "none", color: "var(--nb-muted)", cursor: "pointer" }}>↺</button>
          </div>; });
      })}
      {!def && !group && <div style={{ color: "var(--nb-warn)" }}>未登録のノード種類（プラグインが無い） / Missing plugin</div>}
      {def?.params.map((pd) => { const v = node.params[pd.name] ?? pd.default;
        return <div key={pd.name} style={{ display: "flex", justifyContent: "space-between", padding: "4px 0" }}>
          <span>{pd.name}{pd.unit ? ` (${pd.unit})` : ""}</span>
          {typeof v === "number" ? <NumberField value={v} onCommit={(x) => { history.setParam(node.id, pd.name, x); onChange(); }} /> : <span>{String(v)}</span>}
          {typeof v === "number" && <button title="いまの時間にキーを打つ / add a key at the current time" data-testid={`key-${pd.name}`} onClick={() => { history.setKey(node.id, pd.name, [Math.round((getTime?.() ?? 0) * 100) / 100, v]); onChange(); }} style={{ background: "none", border: "none", color: node.tracks?.[pd.name] ? "var(--nb-accent)" : "var(--nb-muted)", cursor: "pointer" }}>◆</button>}
          <button title="既定値に戻す / reset" onClick={() => { history.setParam(node.id, pd.name, pd.default); onChange(); }} style={{ background: "none", border: "none", color: "var(--nb-muted)", cursor: "pointer" }}>↺</button>
        </div>; })}
      {node.tracks && Object.entries(node.tracks).map(([param, keys]) => <div key={param} data-testid="keys" style={{ marginTop: 8, fontSize: 12 }}>
        <b>◆ {param}</b>{tr(`（キー ${keys.length}）`, ` (${keys.length} keys)`)}
        {keys.map(([t, val], i) => <div key={i} style={{ display: "flex", justifyContent: "space-between" }}><span>{t.toFixed(2)} s</span><span>{val}</span>
          <button title="キーを消す / delete key" onClick={() => { history.removeKey(node.id, param, i); onChange(); }} style={{ background: "none", border: "none", color: "var(--nb-muted)", cursor: "pointer" }}>×</button></div>)}
      </div>)}
    </div>
  );
}
