import { useMemo, useState } from "react";
import type { Graph, Registry } from "../../core/src";
import type { History, Placing } from "./NodeCanvas";
import { nextId, freePos } from "./AddNodeMenu";
import { tr, useLang } from "./i18n";
import { catalog, matches, buildTree, countEntries, favorites, toggleFavorite, recentStore, rememberRecent, closedFolders, toggleFolder, type CatalogEntry, type TreeNode } from "./nodeCatalog";

/** Left panel: the node types as a tree of categories (folders fold), with favourites, recent, tags and a search that narrows the tree. Click or drag to add. */
export function Library({ graph, registry, history, onChange, onPlace }: { graph: Graph; registry: Registry; history: History; onChange(): void; onPlace?(p: Placing): void }) {
  useLang();
  const [q, setQ] = useState(""); const [tag, setTag] = useState<string | null>(null);
  const favs = favorites.use(); const recent = recentStore.use(); const closed = closedFolders.use();
  const all = useMemo(() => catalog(graph, registry), [registry, graph.groups.length]);
  const tags = useMemo(() => [...new Set(all.flatMap((e) => e.tags))].sort(), [all]);
  const shown = useMemo(() => all.filter((e) => matches(e, q) && (!tag || e.tags.includes(tag))), [all, q, tag]);
  const tree = useMemo(() => buildTree(shown), [shown]);
  const byType = useMemo(() => new Map(all.map((e) => [e.type, e])), [all]);
  const add = (type: string) => {
    // click: the node follows the pointer over the canvas until it is placed (Blender style); without a canvas to place on it is added right away
    if (onPlace) { rememberRecent(type); onPlace({ type }); return; }
    const def = registry.nodeTypes.get(type);
    const params = def ? Object.fromEntries(def.params.map((p) => [p.name, p.default])) : {};
    history.addNode({ id: nextId(graph, type), type, pos: freePos(graph, 60, 60), params }); rememberRecent(type); onChange();
  };
  const searching = q.trim() !== "" || tag !== null;
  const row = (e: CatalogEntry, depth: number, key: string) => (
    <div key={key} style={{ display: "flex", alignItems: "center", paddingLeft: 12 + depth * 14, paddingRight: 8 }}>
      <button draggable onDragStart={(ev) => { ev.dataTransfer.setData("application/x-nodebase-type", e.type); ev.dataTransfer.effectAllowed = "copy"; }} onClick={() => add(e.type)}
        title={tr(`${e.type} を追加（クリック）／キャンバスへドラッグ`, `${e.type}: click to add, drag onto the canvas`)}
        style={{ flex: 1, textAlign: "left", padding: "var(--nb-space-1) 0", background: "none", border: "none", color: "var(--nb-fg)", cursor: "pointer", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{e.name}</button>
      <span role="checkbox" aria-checked={favs.includes(e.type)} tabIndex={0} data-testid="fav-toggle" title={favs.includes(e.type) ? tr("お気に入りから外す", "Remove from favourites") : tr("お気に入りに入れる", "Add to favourites")}
        onClick={() => toggleFavorite(e.type)} onKeyDown={(k) => { if (k.key === "Enter" || k.key === " ") { k.preventDefault(); toggleFavorite(e.type); } }}
        style={{ cursor: "pointer", color: favs.includes(e.type) ? "var(--nb-accent)" : "var(--nb-muted)", padding: "0 var(--nb-space-1)" }}>{favs.includes(e.type) ? "★" : "☆"}</span>
    </div>
  );
  const folder = (n: TreeNode, depth: number): React.ReactNode => {
    const open = searching || !closed.includes(n.path);
    return (
      <div key={n.path}>
        <div role="treeitem" aria-expanded={open} tabIndex={0} data-testid="folder" onClick={() => toggleFolder(n.path)} onKeyDown={(k) => { if (k.key === "Enter" || k.key === " ") { k.preventDefault(); toggleFolder(n.path); } }}
          style={{ padding: "var(--nb-space-1) var(--nb-space-3)", paddingLeft: 12 + depth * 14, fontSize: 12, fontWeight: 600, color: "var(--nb-muted)", cursor: "pointer", userSelect: "none" }}>{open ? "▾" : "▸"} {n.name} <span style={{ fontWeight: 400 }}>({countEntries(n)})</span></div>
        {open && <>{n.children.map((c) => folder(c, depth + 1))}{n.entries.map((e) => row(e, depth + 1, e.type))}</>}
      </div>
    );
  };
  const section = (label: string, types: string[], key: string) => { const es = types.map((t) => byType.get(t)).filter((e): e is CatalogEntry => !!e && shown.includes(e)); return es.length ? <div key={key}><div style={{ padding: "var(--nb-space-2) var(--nb-space-3)", fontSize: 11, textTransform: "uppercase", color: "var(--nb-muted)" }}>{label}</div>{es.map((e) => row(e, 0, `${key}:${e.type}`))}</div> : null; };
  return (
    <div data-testid="library" style={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0 }}>
      <div style={{ padding: "var(--nb-space-3) var(--nb-space-3)", fontWeight: 700, color: "var(--nb-fg)" }}>ノード / Nodes</div>
      <input placeholder="種類を検索 / Filter" value={q} onChange={(e) => setQ(e.target.value)} style={{ margin: "0 var(--nb-space-3) var(--nb-space-2)", padding: 6, borderRadius: 6, border: "var(--nb-border-w) solid var(--nb-line)", background: "var(--nb-bg)", color: "var(--nb-fg)" }} />
      <div style={{ overflow: "auto", flex: 1 }} role="tree">
        {section("★ " + tr("お気に入り", "Favourites"), favs, "fav")}
        {!searching && section(tr("最近使った", "Recent"), recent, "recent")}
        {tree.children.map((c) => folder(c, 0))}
        {shown.length === 0 && <div style={{ padding: 12, color: "var(--nb-muted)" }}>なし / none</div>}
      </div>
      {tags.length > 0 && <div data-testid="tag-filter" style={{ display: "flex", flexWrap: "wrap", gap: 4, padding: "var(--nb-space-2) var(--nb-space-3)", borderTop: "var(--nb-border-w) solid var(--nb-line)" }}>
        {tags.map((t) => <span key={t} role="checkbox" aria-checked={tag === t} tabIndex={0} onClick={() => setTag(tag === t ? null : t)} onKeyDown={(k) => { if (k.key === "Enter" || k.key === " ") { k.preventDefault(); setTag(tag === t ? null : t); } }}
          style={{ cursor: "pointer", fontSize: 11, padding: "var(--nb-space-1) var(--nb-space-2)", borderRadius: 10, border: "var(--nb-border-w) solid var(--nb-line)", background: tag === t ? "var(--nb-accent)" : "transparent", color: tag === t ? "var(--nb-on-accent)" : "var(--nb-muted)" }}>#{t}</span>)}
      </div>}
    </div>
  );
}
