import { tr } from "./i18n";
// The node catalogue shown by the Library and the Add-node menu: every type with its category path and tags, plus favourites / recent / open-folder memory.
// ライブラリと追加メニューが使うノード一覧: カテゴリのパス、タグ、お気に入り、最近使った、開いている枝の記憶。
import { useSyncExternalStore } from "react";
import type { Graph, Registry } from "../../core/src";

export interface CatalogEntry { type: string; name: string; path: string[]; tags: string[] }
export const MY_GROUPS = "My groups";
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
/** All node types (and the user's groups under "My groups") with their category path. */
export function catalog(graph: Graph, registry: Registry): CatalogEntry[] {
  const out: CatalogEntry[] = [];
  for (const [type, def] of registry.nodeTypes) out.push({ type, name: def.label ? tr(def.label.ja, def.label.en) : type.split(".").slice(1).join(".") || type, path: def.category ? def.category.split("/").filter(Boolean) : [cap(type.split(".")[0])], tags: def.tags ?? [] });
  for (const g of graph.groups as { id: string }[]) out.push({ type: `group:${g.id}`, name: g.id, path: [MY_GROUPS], tags: [] });
  return out.sort((a, b) => a.path.join("/").localeCompare(b.path.join("/")) || a.name.localeCompare(b.name));
}
/** Does the entry match a search text (name, type, category, tags)? */
export const matches = (e: CatalogEntry, q: string): boolean => { const s = q.trim().toLowerCase(); return !s || [e.type, e.name, e.path.join("/"), ...e.tags].some((x) => x.toLowerCase().includes(s)); };

export interface TreeNode { name: string; path: string; children: TreeNode[]; entries: CatalogEntry[] }
export function buildTree(entries: CatalogEntry[]): TreeNode {
  const root: TreeNode = { name: "", path: "", children: [], entries: [] };
  for (const e of entries) { let n = root; for (const seg of e.path) { let c = n.children.find((x) => x.name === seg); if (!c) { c = { name: seg, path: n.path ? `${n.path}/${seg}` : seg, children: [], entries: [] }; n.children.push(c); } n = c; } n.entries.push(e); }
  return root;
}
export const countEntries = (n: TreeNode): number => n.entries.length + n.children.reduce((a, c) => a + countEntries(c), 0);

// ---- remembered lists (localStorage) ----
export function store<T>(key: string, init: T) {
  const read = (): T => { try { const v = localStorage.getItem(key); return v ? (JSON.parse(v) as T) : init; } catch { return init; } };
  let cur = read(); const subs = new Set<() => void>();
  return { get: () => cur, set(v: T) { cur = v; try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* private mode */ } subs.forEach((f) => f()); }, use: () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => cur) };
}
export const favorites = store<string[]>("nodebase-fav-types", []);
export const toggleFavorite = (type: string) => { const f = favorites.get(); favorites.set(f.includes(type) ? f.filter((t) => t !== type) : [...f, type]); };
export const recentStore = store<string[]>("nodebase-recent-types", []);
export const rememberRecent = (type: string) => recentStore.set([type, ...recentStore.get().filter((x) => x !== type)].slice(0, 5));
/** Folders the user folded (all folders start open). */
export const closedFolders = store<string[]>("nodebase-closed-folders", []);
export const toggleFolder = (path: string) => { const o = closedFolders.get(); closedFolders.set(o.includes(path) ? o.filter((p) => p !== path) : [...o, path]); };
