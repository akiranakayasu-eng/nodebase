import { usePanelPref } from "./panelPrefs";
import { useMemo, useState } from "react";
import type { Graph, Registry } from "../../core/src";
import type { History } from "./NodeCanvas";
import { tr, useLang } from "./i18n";
import { familyId, familyLook } from "./nodeFamily";
import { catalog, matches, buildTree, countEntries, favorites, toggleFavorite, recentStore, rememberRecent, closedFolders, toggleFolder, type CatalogEntry, type TreeNode } from "./nodeCatalog";

/** Left panel: the node types as a tree of categories (folders fold), with favourites, recent, tags and a search that narrows the tree. Drag onto the canvas to add (no click-to-add). */
export function Library({ graph, registry }: { graph: Graph; registry: Registry; history?: History; onChange?(): void }) {
  useLang();
  const [q, setQ] = useState(""); const [tag, setTag] = useState<string | null>(null); const [fam, setFam] = useState<string | null>(null);
  const showFav = usePanelPref("library", "favorites"), showRecent = usePanelPref("library", "recent");
  const favs = favorites.use(); const recent = recentStore.use(); const closed = closedFolders.use();
  const all = useMemo(() => catalog(graph, registry), [registry, graph.groups.length]);
  const tags = useMemo(() => [...new Set(all.flatMap((e) => e.tags))].sort(), [all]);
  const famOf = (e: CatalogEntry) => familyId(registry.nodeTypes.get(e.type), e.type);
  const families = useMemo(() => { const ids: string[] = []; for (const e of all) { const f = famOf(e); if (!ids.includes(f)) ids.push(f); } return ids.map((id) => familyLook(registry, id)); }, [all, registry]);
  const shown = useMemo(() => all.filter((e) => matches(e, q) && (!tag || e.tags.includes(tag)) && (!fam || famOf(e) === fam)), [all, q, tag, fam]);
  const tree = useMemo(() => buildTree(shown), [shown]);
  const byType = useMemo(() => new Map(all.map((e) => [e.type, e])), [all]);
  const searching = q.trim() !== "" || tag !== null || fam !== null;
  const row = (e: CatalogEntry, depth: number, key: string) => (
    <div key={key} style={{ display: "flex", alignItems: "center", paddingLeft: 12 + depth * 14, paddingRight: 8 }}>
      <button draggable onDragStart={(ev) => { rememberRecent(e.type); ev.dataTransfer.setData("application/x-nodebase-type", e.type); ev.dataTransfer.effectAllowed = "copy"; }}
        title={tr(`${e.type}: キャンバスへドラッグして追加`, `${e.type}: drag onto the canvas to add`)}
        style={{ flex: 1, textAlign: "left", boxSizing: "border-box", display: "flex", alignItems: "center", padding: "0 var(--nb-space-2)", height: "var(--nb-ctl-h)", margin: "var(--nb-border-w) 0", background: "var(--nb-panel)", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: "var(--nb-radius-sm)", color: "var(--nb-fg)", cursor: "grab", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{e.name}</button>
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
          style={{ padding: "var(--nb-space-1) var(--nb-space-3)", paddingLeft: 12 + depth * 14, fontSize: "var(--nb-font-body)", fontWeight: 600, color: "var(--nb-muted)", cursor: "pointer", userSelect: "none" }}>{open ? "▾" : "▸"} {n.name} <span style={{ fontWeight: 400 }}>({countEntries(n)})</span></div>
        {open && <>{n.children.map((c) => folder(c, depth + 1))}{n.entries.map((e) => row(e, depth + 1, e.type))}</>}
      </div>
    );
  };
  const section = (label: string, types: string[], key: string) => { const es = types.map((t) => byType.get(t)).filter((e): e is CatalogEntry => !!e && shown.includes(e)); if (!es.length) return null; const path = `__${key}`; const open = searching || !closed.includes(path); // Favourites / Recent fold like folders (state remembered)
    return <div key={key}><div role="treeitem" aria-expanded={open} tabIndex={0} data-testid={`section-${key}`} title={open ? tr("クリックで閉じる", "Click to collapse") : tr("クリックで開く", "Click to expand")} onClick={() => toggleFolder(path)} onKeyDown={(k) => { if (k.key === "Enter" || k.key === " ") { k.preventDefault(); toggleFolder(path); } }} style={{ padding: "var(--nb-space-2) var(--nb-space-3)", fontSize: "var(--nb-font-section)", textTransform: "uppercase", color: "var(--nb-muted)", cursor: "pointer", userSelect: "none" }}>{open ? "▾" : "▸"} {label} <span style={{ fontWeight: 400 }}>({es.length})</span></div>{open && es.map((e) => row(e, 0, `${key}:${e.type}`))}</div>; };
  return (
    <div data-testid="library" style={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0 }}>
      <div style={{ padding: "var(--nb-space-3) var(--nb-space-3)", fontWeight: 700, color: "var(--nb-fg)" }}>ノード / Nodes</div>
      <input placeholder="種類を検索 / Filter" value={q} onChange={(e) => setQ(e.target.value)} style={{ boxSizing: "border-box", height: "var(--nb-ctl-h)", margin: "0 var(--nb-space-3) var(--nb-space-2)", padding: "0 var(--nb-space-2)", borderRadius: 6, border: "var(--nb-border-w) solid var(--nb-line)", background: "var(--nb-bg)", color: "var(--nb-fg)" }} />
      {families.length > 1 && <div data-testid="family-filter" style={{ display: "flex", flexWrap: "wrap", gap: "var(--nb-space-1)", padding: "0 var(--nb-space-3) var(--nb-space-2)" }}>
        {families.map((f) => <span key={f.id} role="checkbox" aria-checked={fam === f.id} tabIndex={0} title={tr(`${f.name} だけを表示`, `Show only ${f.name}`)} onClick={() => setFam(fam === f.id ? null : f.id)} onKeyDown={(k) => { if (k.key === "Enter" || k.key === " ") { k.preventDefault(); setFam(fam === f.id ? null : f.id); } }}
          style={{ cursor: "pointer", fontSize: "var(--nb-font-section)", boxSizing: "border-box", height: "var(--nb-ctl-h)", display: "inline-flex", alignItems: "center", gap: "var(--nb-space-1)", padding: "0 var(--nb-space-2)", borderRadius: "var(--nb-radius-lg)", border: `var(--nb-border-w) solid ${fam === f.id ? f.color : "var(--nb-line)"}`, background: fam === f.id ? f.color : "transparent", color: fam === f.id ? "var(--nb-on-band)" : "var(--nb-muted)" }}><span aria-hidden style={{ color: "inherit" }}>{f.icon}</span>{f.name}</span>)}
      </div>}
      <div style={{ overflow: "auto", flex: 1 }} role="tree">
        {showFav && section("★ " + tr("お気に入り", "Favourites"), favs, "fav")}
        {!searching && showRecent && section(tr("最近使った", "Recent"), recent, "recent")}
        {tree.children.map((c) => folder(c, 0))}
        {shown.length === 0 && <div style={{ padding: 12, color: "var(--nb-muted)" }}>なし / none</div>}
      </div>
      {tags.length > 0 && <div data-testid="tag-filter" style={{ display: "flex", flexWrap: "wrap", gap: 4, padding: "var(--nb-space-2) var(--nb-space-3)", borderTop: "var(--nb-border-w) solid var(--nb-line)" }}>
        {tags.map((t) => <span key={t} role="checkbox" aria-checked={tag === t} tabIndex={0} onClick={() => setTag(tag === t ? null : t)} onKeyDown={(k) => { if (k.key === "Enter" || k.key === " ") { k.preventDefault(); setTag(tag === t ? null : t); } }}
          style={{ cursor: "pointer", fontSize: "var(--nb-font-section)", boxSizing: "border-box", height: "var(--nb-ctl-h)", display: "inline-flex", alignItems: "center", padding: "0 var(--nb-space-2)", borderRadius: 10, border: "var(--nb-border-w) solid var(--nb-line)", background: tag === t ? "var(--nb-accent)" : "transparent", color: tag === t ? "var(--nb-on-accent)" : "var(--nb-muted)" }}>#{t}</span>)}
      </div>}
    </div>
  );
}
