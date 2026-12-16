import type { NodeTypeDef, ParamDef } from "../../core/src";
import type { History } from "./NodeCanvas";

/** Per-node choice of which parameters are drawn inside the node (names, in a list). Saved with the node like "$mute". */
export const PINS_KEY = "$pins";
const simple = (pd: ParamDef) => typeof pd.default === "number" || typeof pd.default === "boolean";

/** The parameters drawn inside a node: the user's list if there is one, else those marked `primary`, else the first two numbers / switches. */
export function pinnedParams(def: NodeTypeDef | undefined, params: Record<string, unknown>): ParamDef[] {
  if (!def) return [];
  const mine = params[PINS_KEY];
  if (Array.isArray(mine)) return def.params.filter((pd) => simple(pd) && mine.includes(pd.name));
  const marked = def.params.filter((pd) => pd.primary && simple(pd));
  return marked.length ? marked : def.params.filter(simple).slice(0, 2);
}
/** Show or hide one parameter inside the node (one undo step). */
export function togglePin(history: History, nodeId: string, def: NodeTypeDef, params: Record<string, unknown>, name: string): void {
  const now = pinnedParams(def, params).map((p) => p.name);
  const next = now.includes(name) ? now.filter((n) => n !== name) : [...now, name];
  history.setParam(nodeId, PINS_KEY, def.params.map((p) => p.name).filter((n) => next.includes(n)));
}
