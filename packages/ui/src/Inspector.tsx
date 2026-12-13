import { tr, useLang } from "./i18n";
import { useRef, useState } from "react";
import { GROUP_PREFIX, type Graph, type GroupDef, type Registry } from "../../core/src";
import type { History } from "./NodeCanvas";

/** Numeric values: click to type, drag left/right to scrub (Shift = x10, Alt = x0.1), Up/Down arrows while typing. `mixed` shows "—" for several different values. */
const stepOf = (v: number) => (Number.isInteger(v) ? 1 : 0.01);
const clean = (v: number) => Number(v.toFixed(6));
function NumberField({ value, onCommit, mixed }: { value: number; onCommit(v: number): void; mixed?: boolean }) {
  const [editing, setEditing] = useState(false); const [text, setText] = useState(String(value));
  const drag = useRef<{ x: number; v: number; moved: boolean } | null>(null);
  if (!editing) return (
    <button data-testid="number-field" title={tr("クリックで入力、左右にドラッグで変更 (Shift = 10 倍, Alt = 0.1 倍)", "Click to type, drag left/right to change (Shift = x10, Alt = x0.1)")}
      onPointerDown={(e) => { drag.current = { x: e.clientX, v: value, moved: false }; (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); }}
      onPointerMove={(e) => { const d = drag.current; if (!d) return; const dx = e.clientX - d.x; if (!d.moved && Math.abs(dx) < 3) return; d.moved = true;
        const k = e.shiftKey ? 10 : e.altKey ? 0.1 : 1; onCommit(clean(d.v + Math.round(dx / 2) * stepOf(d.v) * k)); }}
      onPointerUp={(e) => { const d = drag.current; drag.current = null; (e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId); if (d && !d.moved) { setText(mixed ? "" : String(value)); setEditing(true); } }}
      style={{ color: "var(--nb-accent)", background: "none", border: "none", cursor: "ew-resize", font: "inherit", touchAction: "none" }}>{mixed ? "—" : value}</button>
  );
  const commit = () => { const v = Number(text); if (text.trim() !== "" && Number.isFinite(v)) onCommit(v); setEditing(false); };
  const bump = (dir: number, e: React.KeyboardEvent) => { const cur = Number(text); const base = Number.isFinite(cur) && text.trim() !== "" ? cur : value; const k = e.shiftKey ? 10 : e.altKey ? 0.1 : 1; const nv = clean(base + dir * stepOf(base) * k); setText(String(nv)); onCommit(nv); };
  return <input autoFocus value={text} onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === "Enter") commit(); else if (e.key === "Escape") setEditing(false); else if (e.key === "ArrowUp") { e.preventDefault(); bump(1, e); } else if (e.key === "ArrowDown") { e.preventDefault(); bump(-1, e); } }} style={{ width: 80 }} />;
}

export function Inspector({ graph, registry, history, selectedId, selectedIds, onChange, getTime }: { getTime?(): number; graph: Graph; registry: Registry; history: History; selectedId?: string; selectedIds?: string[]; onChange(): void }) {
  useLang();
  const multi = (selectedIds ?? []).map((id) => graph.nodes.find((n) => n.id === id)).filter((n): n is NonNullable<typeof n> => !!n);
  if (multi.length > 1) return <MultiInspector nodes={multi} registry={registry} history={history} onChange={onChange} />;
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

/** Several nodes selected: parameters they share (same name, number) are edited together; different values show "—" (mixed). */
function MultiInspector({ nodes, registry, history, onChange }: { nodes: { id: string; type: string; params: Record<string, unknown> }[]; registry: Registry; history: History; onChange(): void }) {
  const defs = nodes.map((n) => registry.nodeTypes.get(n.type));
  const shared = defs[0] && defs.every(Boolean) ? defs[0].params.filter((pd) => defs.every((d) => d!.params.some((q) => q.name === pd.name))) : [];
  const rows = shared.map((pd) => ({ pd, vals: nodes.map((n, i) => n.params[pd.name] ?? defs[i]!.params.find((q) => q.name === pd.name)!.default) })).filter((r) => r.vals.every((v) => typeof v === "number"));
  return (
    <div style={{ padding: 12, color: "var(--nb-fg)" }} data-testid="multi-inspector">
      <div style={{ fontWeight: 700, marginBottom: 8 }}>{tr(`${nodes.length} 個のノードを選択中`, `${nodes.length} nodes selected`)}</div>
      {rows.length === 0 && <div style={{ color: "var(--nb-muted)" }}>{tr("共通のパラメータがありません", "No parameters in common")}</div>}
      {rows.map(({ pd, vals }) => {
        const mixed = !vals.every((v) => v === vals[0]);
        return <div key={pd.name} style={{ display: "flex", justifyContent: "space-between", padding: "4px 0" }}>
          <span>{pd.name}{pd.unit ? ` (${pd.unit})` : ""}{mixed && <span style={{ color: "var(--nb-muted)", fontSize: 11 }}> {tr("混在", "mixed")}</span>}</span>
          <NumberField value={vals[0] as number} mixed={mixed} onCommit={(x) => { history.batch("setParam", () => { for (const n of nodes) history.setParam(n.id, pd.name, x); }); onChange(); }} />
        </div>; })}
    </div>
  );
}
