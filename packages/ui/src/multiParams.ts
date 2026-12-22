// Several nodes selected: the parameters they share and how to set one on all of them as ONE undo step. Pure (no React), testable without a DOM.
// A parameter is "shared" when at least two selected nodes have one of the same kind under the same key: ParamDef.shared (declared by the plugin) or else the name.
// 複数ノードを選んだとき: 同じキー（ParamDef.shared、無ければ名前）・同じ型のパラメータを共通欄にし、全部に 1 回の取り消しで反映する。
import type { Registry } from "../../core/src";
import type { History } from "./NodeCanvas";

export type SharedKind = "number" | "boolean";
export interface SharedParam {
  key: string; kind: SharedKind; unit?: string; min?: number; max?: number;
  /** the nodes that have it: their own param name and current value */
  has: { id: string; name: string; v: number | boolean }[];
  /** true when the values differ ("mixed") */
  mixed: boolean;
}
type N = { id: string; type: string; params: Record<string, unknown> };

const kindOf = (v: unknown): SharedKind | null => typeof v === "number" ? "number" : typeof v === "boolean" ? "boolean" : null;

function collect(nodes: N[], registry: Registry): SharedParam[] {
  const map = new Map<string, SharedParam>();
  for (const n of nodes) for (const pd of registry.nodeTypes.get(n.type)?.params ?? []) {
    const v = n.params[pd.name] ?? pd.default; const kind = kindOf(v); if (!kind) continue;
    const key = pd.shared ?? pd.name; const id = `${key}\u0000${kind}`;
    const r = map.get(id) ?? { key, kind, unit: pd.unit, min: pd.min, max: pd.max, has: [], mixed: false };
    if (!r.has.some((h) => h.id === n.id)) r.has.push({ id: n.id, name: pd.name, v: v as number | boolean }); map.set(id, r);
  }
  for (const r of map.values()) r.mixed = !r.has.every((h) => h.v === r.has[0].v);
  return [...map.values()];
}
/** Editable rows: shared by at least two of the nodes. Those that all nodes have come first. */
export function sharedParams(nodes: N[], registry: Registry): SharedParam[] { return collect(nodes, registry).filter((r) => r.has.length >= 2).sort((a, b) => b.has.length - a.has.length); }
/** Rows only one node has: shown greyed, changeable only when that node is selected alone. */
export function singleOnlyParams(nodes: N[], registry: Registry): SharedParam[] { return collect(nodes, registry).filter((r) => r.has.length < 2); }

/** Set the shared key `key` to `v` on every selected node that has it with this kind, as one undo step. Returns the ids changed. */
export function setShared(history: History, registry: Registry, nodes: N[], selection: ReadonlySet<string>, key: string, v: number | boolean): string[] {
  const kind = kindOf(v); const todo: [string, string][] = [];
  for (const n of nodes) { if (!selection.has(n.id)) continue;
    const pd = (registry.nodeTypes.get(n.type)?.params ?? []).find((p) => (p.shared ?? p.name) === key && kindOf(n.params[p.name] ?? p.default) === kind); if (pd) todo.push([n.id, pd.name]); }
  if (todo.length > 1) history.batch("setParam", () => { for (const [id, name] of todo) history.setParam(id, name, v); });
  else if (todo.length === 1) history.setParam(todo[0][0], todo[0][1], v);
  return todo.map((t) => t[0]);
}

/** A control on one node (name = its own param name): with several nodes selected and that node among them, it sets the whole shared key on all; otherwise only that param. */
export function setOnSelection(history: History, registry: Registry, nodes: N[], selection: ReadonlySet<string>, from: string, name: string, v: number | boolean): string[] {
  const fn = nodes.find((n) => n.id === from); const pd = fn && (registry.nodeTypes.get(fn.type)?.params ?? []).find((p) => p.name === name);
  if (!fn || !pd || selection.size < 2 || !selection.has(from)) { history.setParam(from, name, v); return [from]; }
  const ids = setShared(history, registry, nodes, selection, pd.shared ?? pd.name, v);
  if (!ids.includes(from)) { history.setParam(from, name, v); ids.push(from); }
  return ids;
}
