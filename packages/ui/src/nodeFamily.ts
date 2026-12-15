// Which family a node type belongs to, and how it looks (band colour, icon, name). App-neutral: the app's plugin registers names / colours / icons.
import type { NodeTypeDef, Registry } from "../../core/src";
import { GROUP_PREFIX } from "../../core/src";
import { familyPalette, groupBand } from "./theme";

export interface FamilyLook { id: string; name: string; icon: string; color: string }
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/** The family id of a node type: its `family`, else the first part of its category, else the part of the type before the first dot. */
export function familyId(def: NodeTypeDef | undefined, type: string): string {
  if (type.startsWith(GROUP_PREFIX)) return "group";
  return (def?.family ?? def?.category?.split("/").filter(Boolean)[0] ?? type.split(".")[0] ?? "other").toLowerCase();
}

/** The look of a family: the app's registration first, else a colour from the base palette (stable: by order of first appearance among the registered node types). */
export function familyLook(registry: Registry, id: string): FamilyLook {
  const reg = registry.families.get(id);
  if (id === "group") return { id, name: reg?.name ?? "Group", icon: reg?.icon ?? "⊞", color: reg?.color ?? groupBand };
  const order: string[] = []; for (const d of registry.nodeTypes.values()) { const f = familyId(d, d.type); if (!order.includes(f)) order.push(f); }
  const i = Math.max(0, order.indexOf(id));
  return { id, name: reg?.name ?? cap(id), icon: reg?.icon ?? cap(id).slice(0, 1), color: reg?.color ?? familyPalette[i % familyPalette.length] };
}
