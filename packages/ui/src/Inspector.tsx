import { ContextMenu, type ContextItem } from "./ContextMenu";
import { tr, useLang } from "./i18n";
import { useRef, useState } from "react";
import { GROUP_PREFIX, type Graph, type GroupDef, type Registry } from "../../core/src";
import type { History } from "./NodeCanvas";

/** Numeric values: click to type, drag left/right to scrub (Shift = x10, Alt = x0.1), Up/Down arrows while typing. `mixed` shows "—" for several different values. */
const stepOf = (v: number) => (Number.isInteger(v) ? 1 : 0.01);
const clean = (v: number) => Number(v.toFixed(6));
/** Drag the label left/right to change the value (Adobe "scrubby"): Shift = x10, Alt = x0.1. Clicking does nothing. */
function ScrubLabel({ value, onCommit, min, max, children }: { value: number; onCommit(v: number): void; min?: number; max?: number; children: React.ReactNode }) {
  const d = useRef<{ x: number; v: number; moved: boolean } | null>(null);
  const lim = (v: number) => (typeof min === "number" && typeof max === "number" && max > min ? Math.min(max, Math.max(min, v)) : v);
  return <span data-testid="scrub-label" title={tr("左右にドラッグで値を変更 (Shift = 10 倍, Alt = 0.1 倍)", "Drag left/right to change the value (Shift = x10, Alt = x0.1)")} style={{ cursor: "ew-resize", touchAction: "none", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", userSelect: "none" }}
    onPointerDown={(e) => { if (e.button !== 0) return; d.current = { x: e.clientX, v: value, moved: false }; (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); }}
    onPointerMove={(e) => { const s = d.current; if (!s) return; const dx = e.clientX - s.x; if (!s.moved && Math.abs(dx) < 3) return; s.moved = true; const k = e.shiftKey ? 10 : e.altKey ? 0.1 : 1; onCommit(lim(clean(s.v + Math.round(dx / 2) * stepOf(s.v) * k))); }}
    onPointerUp={(e) => { d.current = null; (e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId); }}>{children}</span>;
}
/** One parameter row: name | value (fixed share, so numbers line up down the column) | key button | reset button. */
const rowStyle: React.CSSProperties = { display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1.3fr) var(--nb-space-5) var(--nb-space-5)", alignItems: "center", columnGap: "var(--nb-space-2)", padding: "var(--nb-space-1) 0" };
const miniBtn: React.CSSProperties = { background: "none", border: "none", cursor: "pointer", padding: 0 };
/** A parameter with both min and max shows its value as a bar (Blender style): the filled part is the share of the range. */
function NumberField({ value, onCommit, mixed, min, max, onReset }: { value: number; onCommit(v: number): void; mixed?: boolean; min?: number; max?: number; onReset?(): void }) {
  const ranged = typeof min === "number" && typeof max === "number" && max > min;
  const lim = (v: number) => (ranged ? Math.min(max!, Math.max(min!, v)) : v);
  const pct = ranged && !mixed ? Math.round(((lim(value) - min!) / (max! - min!)) * 100) : 0;
  const commitTo = onCommit; onCommit = (v: number) => commitTo(lim(v));
  const [editing, setEditing] = useState(false); const [text, setText] = useState(String(value));
  const drag = useRef<{ x: number; v: number; moved: boolean } | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const items: ContextItem[] = [
    { id: "reset", label: tr("既定値に戻す", "Reset to default"), disabled: !onReset, run: () => { onReset?.(); setMenu(null); } },
    { id: "copy", label: tr("値をコピー", "Copy value"), run: () => { void navigator.clipboard?.writeText(String(value)).catch(() => undefined); setMenu(null); } },
    { id: "paste", label: tr("値を貼り付け", "Paste value"), run: () => { setMenu(null); void navigator.clipboard?.readText().then((t) => { const v = Number(t.trim()); if (t.trim() !== "" && Number.isFinite(v)) onCommit(v); }).catch(() => undefined); } },
  ];
  const withMenu = (el: React.ReactElement) => <>{el}{menu && <ContextMenu items={items} screen={menu} onClose={() => setMenu(null)} />}</>;
  if (!editing) return withMenu(
    <button data-testid="number-field" title={tr("クリックで入力、左右にドラッグで変更 (Shift = 10 倍, Alt = 0.1 倍)", "Click to type, drag left/right to change (Shift = x10, Alt = x0.1)")}
      onClick={(e) => { if (e.detail === 0) { setText(mixed ? "" : String(value)); setEditing(true); } /* keyboard (Enter / Space) or Tab from the previous field */ }}
      onContextMenu={(e) => { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY }); }}
      onPointerDown={(e) => { if (e.button !== 0) return; if ((e.ctrlKey || e.metaKey) && onReset) { e.preventDefault(); onReset(); return; } drag.current = { x: e.clientX, v: value, moved: false }; (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); }}
      onPointerMove={(e) => { const d = drag.current; if (!d) return; const dx = e.clientX - d.x; if (!d.moved && Math.abs(dx) < 3) return; d.moved = true;
        const k = e.shiftKey ? 10 : e.altKey ? 0.1 : 1; onCommit(clean(d.v + Math.round(dx / 2) * stepOf(d.v) * k)); }}
      onDoubleClick={() => onReset?.()}
      onPointerUp={(e) => { const d = drag.current; drag.current = null; (e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId); if (d && !d.moved) { setText(mixed ? "" : String(value)); setEditing(true); } }}
      style={{ color: "var(--nb-accent)", background: ranged ? `linear-gradient(to right, var(--nb-line) ${pct}%, transparent ${pct}%)` : "none", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: "var(--nb-radius-sm)", padding: "var(--nb-space-1) var(--nb-space-2)", width: "100%", boxSizing: "border-box", textAlign: "center", cursor: "ew-resize", font: "inherit", touchAction: "none" }}>{mixed ? "—" : value}</button>
  );
  const commit = () => { const v = Number(text); if (text.trim() !== "" && Number.isFinite(v)) onCommit(v); setEditing(false); };
  const bump = (dir: number, e: React.KeyboardEvent) => { const cur = Number(text); const base = Number.isFinite(cur) && text.trim() !== "" ? cur : value; const k = e.shiftKey ? 10 : e.altKey ? 0.1 : 1; const nv = clean(base + dir * stepOf(base) * k); setText(String(nv)); onCommit(nv); };
  return withMenu(<input autoFocus data-nf="1" onDoubleClick={() => { if (onReset) { onReset(); setEditing(false); } }} onContextMenu={(e) => { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY }); }} value={text} onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === "Tab") { const all = [...document.querySelectorAll<HTMLElement>("[data-testid=number-field], input[data-nf]")]; const i = all.indexOf(e.currentTarget), t = all[i + (e.shiftKey ? -1 : 1)]; if (t && t.tagName === "BUTTON") { e.preventDefault(); commit(); window.setTimeout(() => t.click(), 0); } else commit(); } else if (e.key === "Enter") commit(); else if (e.key === "Escape") setEditing(false); else if (e.key === "ArrowUp") { e.preventDefault(); bump(1, e); } else if (e.key === "ArrowDown") { e.preventDefault(); bump(-1, e); } }} style={{ width: "100%", boxSizing: "border-box", textAlign: "center" }} />);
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
          return <div key={key} style={rowStyle}>
            <span>{inner.id}.{pd.name}{key in node.params ? " ●" : ""}</span>
            <NumberField value={v} min={pd.min} max={pd.max} onReset={() => { history.clearParam(node.id, key); onChange(); }} onCommit={(x) => { history.setParam(node.id, key, x); onChange(); }} />
            <span />
            <button title="グループの値に戻す / reset to group value" onClick={() => { history.clearParam(node.id, key); onChange(); }} style={{ ...miniBtn, color: "var(--nb-muted)" }}>↺</button>
          </div>; });
      })}
      {!def && !group && <div style={{ color: "var(--nb-warn)" }}>未登録のノード種類（プラグインが無い） / Missing plugin</div>}
      {def?.params.map((pd) => { const v = node.params[pd.name] ?? pd.default;
        return <div key={pd.name} style={rowStyle}>
          {typeof v === "number" ? <ScrubLabel value={v} min={pd.min} max={pd.max} onCommit={(x) => { history.setParam(node.id, pd.name, x); onChange(); }}>{pd.name}{pd.unit ? ` (${pd.unit})` : ""}</ScrubLabel> : <span>{pd.name}{pd.unit ? ` (${pd.unit})` : ""}</span>}
          {typeof v === "number" ? <NumberField value={v} min={pd.min} max={pd.max} onReset={() => { history.setParam(node.id, pd.name, pd.default); onChange(); }} onCommit={(x) => { history.setParam(node.id, pd.name, x); onChange(); }} /> : <span style={{ textAlign: "center" }}>{String(v)}</span>}
          {typeof v === "number" ? <button title="いまの時間にキーを打つ / add a key at the current time" data-testid={`key-${pd.name}`} onClick={() => { history.setKey(node.id, pd.name, [Math.round((getTime?.() ?? 0) * 100) / 100, v]); onChange(); }} style={{ ...miniBtn, color: node.tracks?.[pd.name] ? "var(--nb-accent)" : "var(--nb-muted)" }}>◆</button> : <span />}
          <button title="既定値に戻す / reset" onClick={() => { history.setParam(node.id, pd.name, pd.default); onChange(); }} style={{ ...miniBtn, color: "var(--nb-muted)" }}>↺</button>
        </div>; })}
      {node.tracks && Object.entries(node.tracks).map(([param, keys]) => <div key={param} data-testid="keys" style={{ marginTop: 8, fontSize: 12 }}>
        <b>◆ {param}</b>{tr(`（キー ${keys.length}）`, ` (${keys.length} keys)`)}
        {keys.map(([t, val], i) => <div key={i} style={{ display: "flex", justifyContent: "space-between" }}><span>{t.toFixed(2)} s</span><span>{val}</span>
          <button title="キーを消す / delete key" onClick={() => { history.removeKey(node.id, param, i); onChange(); }} style={{ background: "none", border: "none", color: "var(--nb-muted)", cursor: "pointer" }}>×</button></div>)}
      </div>)}
    </div>
  );
}

/** Several nodes selected: every number parameter of any of them is listed; if the nodes differ (different values, or some do not have it) it shows "—" and "mixed". Editing sets it on the nodes that have it. */
function MultiInspector({ nodes, registry, history, onChange }: { nodes: { id: string; type: string; params: Record<string, unknown> }[]; registry: Registry; history: History; onChange(): void }) {
  const names = new Map<string, { unit?: string; has: { id: string; v: number }[] }>();
  for (const n of nodes) for (const pd of registry.nodeTypes.get(n.type)?.params ?? []) {
    const v = n.params[pd.name] ?? pd.default; if (typeof v !== "number") continue;
    const r = names.get(pd.name) ?? { unit: pd.unit, has: [] }; r.has.push({ id: n.id, v }); names.set(pd.name, r);
  }
  const rows = [...names.entries()].sort((a, b) => b[1].has.length - a[1].has.length);
  return (
    <div style={{ padding: 12, color: "var(--nb-fg)" }} data-testid="multi-inspector">
      <div style={{ fontWeight: 700, marginBottom: 8 }}>{tr(`${nodes.length} 個のノードを選択中`, `${nodes.length} nodes selected`)}</div>
      {rows.length === 0 && <div style={{ color: "var(--nb-muted)" }}>{tr("数値のパラメータがありません", "No number parameters")}</div>}
      {rows.map(([name, r]) => {
        const mixed = r.has.length < nodes.length || !r.has.every((h) => h.v === r.has[0].v);
        return <div key={name} style={rowStyle}>
          <span>{name}{r.unit ? ` (${r.unit})` : ""}{mixed && <span style={{ color: "var(--nb-muted)", fontSize: 11 }}> {tr("混在", "mixed")}</span>}{r.has.length < nodes.length && <span style={{ color: "var(--nb-muted)", fontSize: 11 }}> ({r.has.length}/{nodes.length})</span>}</span>
          <NumberField value={r.has[0].v} mixed={mixed} onCommit={(x) => { history.batch("setParam", () => { for (const h of r.has) history.setParam(h.id, name, x); }); onChange(); }} />
        </div>; })}
    </div>
  );
}
