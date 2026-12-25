import { usePanelPref } from "./panelPrefs";
import { useMemo, useState } from "react";
import type { Graph, Registry } from "../../core/src";
import type { History } from "./NodeCanvas";
import { tr, useLang } from "./i18n";
import { insertExample } from "./HelpSection";
import { patches, makePatch, addPatch, removePatch, renamePatch, parsePatch, patchAsExample, missingTypes, type Patch } from "./patchStore";
import { familyId, familyLook } from "./nodeFamily";
import { catalog, matches, buildTree, countEntries, favorites, toggleFavorite, recentStore, rememberRecent, closedFolders, toggleFolder, type CatalogEntry, type TreeNode } from "./nodeCatalog";

/** Left panel: the node types as a tree of categories (folders fold), with favourites, recent, tags and a search that narrows the tree. Drag onto the canvas to add (no click-to-add). */
export function Library({ graph, registry, history, onChange, selection, onSelect, onNotice }: { graph: Graph; registry: Registry; history?: History; onChange?(): void; selection?: Iterable<string>; onSelect?(ids: string[]): void; onNotice?(t: string): void }) {
  const lang = useLang();
  const [q, setQ] = useState(""); const [tag, setTag] = useState<string | null>(null); const [fam, setFam] = useState<string | null>(null);
  const showFav = usePanelPref("library", "favorites"), showRecent = usePanelPref("library", "recent");
  const mine = patches.use(); const [pname, setPname] = useState<string>(""); const [pnote, setPnote] = useState<string>(""); const [renaming, setRenaming] = useState<string | null>(null); const [view, setView] = useState<"nodes" | "patches">("nodes");
  const favs = favorites.use(); const recent = recentStore.use(); const closed = closedFolders.use();
  const all = useMemo(() => catalog(graph, registry), [registry, graph.groups.length, lang]);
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

  const sel = [...(selection ?? [])];
  const savePatch = () => { const p = makePatch(graph, sel, pname, pnote); if (!p) { onNotice?.(tr("保存するノードを選び、名前を入れてください", "Select nodes and enter a name")); return; } addPatch(p); setPname(""); setPnote(""); onNotice?.(tr(`マイパッチ「${p.name}」を保存しました`, `Saved patch "${p.name}"`)); };
  const addMine = (p: Patch, at?: [number, number]) => { if (!history) return; const ids = insertExample(graph, history, patchAsExample(p), at); onSelect?.(ids); onChange?.(); window.dispatchEvent(new Event("nodebase:fit-view")); };
  const exportMine = (p: Patch) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(p, null, 2)], { type: "application/json" })); a.download = `${p.name.replace(/[^\w\-]+/g, "_") || "patch"}.nbpatch`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
  const importMine = (f: File | undefined) => { if (!f) return; void f.text().then((t) => { try { const p = parsePatch(t); addPatch({ ...p, id: `p${Date.now().toString(36)}` }); onNotice?.(tr(`パッチ「${p.name}」を読み込みました`, `Imported patch "${p.name}"`)); } catch (e) { onNotice?.(String((e as Error).message)); } }); };
  const mini = { height: "var(--nb-ctl-h)", padding: "0 var(--nb-space-2)", cursor: "pointer", color: "var(--nb-fg)", background: "transparent", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: "var(--nb-radius-sm)", whiteSpace: "nowrap", maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis", boxSizing: "border-box", fontSize: "var(--nb-font-body)" } as const;
  const fld = { boxSizing: "border-box", height: "var(--nb-ctl-h)", padding: "0 var(--nb-space-2)", borderRadius: "var(--nb-radius-sm)", border: "var(--nb-border-w) solid var(--nb-line)", background: "var(--nb-bg)", color: "var(--nb-fg)", minWidth: 0 } as const;
  const myPatches = <div data-testid="my-patches" key="mine" style={{ borderBottom: "var(--nb-border-w) solid var(--nb-line)", padding: "var(--nb-space-2) var(--nb-space-3)" }}>
    <div style={{ fontWeight: 600, color: "var(--nb-muted)", fontSize: "var(--nb-font-body)" }}>My patches <span style={{ fontWeight: 400 }}>({mine.length}) · {tr("部品（ショー全体ではありません）", "parts, not whole shows")}</span></div>
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--nb-space-1)", marginTop: "var(--nb-space-1)" }}>
      <input data-testid="patch-name" placeholder={tr("名前", "Name")} value={pname} onChange={(e) => setPname(e.target.value)} style={fld} />
      <input placeholder={tr("説明・#タグ（任意）", "Note, #tags (optional)")} value={pnote} onChange={(e) => setPnote(e.target.value)} style={fld} />
      <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--nb-space-1)" }}>
        <button data-testid="patch-save" aria-disabled={sel.length === 0 || !pname.trim()} title={tr("選んだノード（グループ 1 つなら中身）を保存", "Save the selected nodes (a single group saves its inside)")} onClick={savePatch} style={{ ...mini, opacity: sel.length === 0 || !pname.trim() ? 0.5 : 1 }}>{tr("パッチ保存", "Save patch")}</button>
        <label style={{ ...mini, display: "inline-flex", alignItems: "center" }} title={tr("パッチのファイル（.nbpatch）を読み込む", "Import a patch file (.nbpatch)")}>{tr("読込", "Import")}<input type="file" accept=".nbpatch,.json" hidden onChange={(e) => { importMine(e.target.files?.[0]); e.target.value = ""; }} /></label></div>
    </div>
    {mine.map((p) => { const miss = missingTypes(p, (t) => registry.nodeTypes.has(t)); return <div key={p.id} data-testid="patch-row" draggable={renaming !== p.id} onDragStart={(ev) => { ev.dataTransfer.setData("application/x-nodebase-patch", JSON.stringify(patchAsExample(p))); ev.dataTransfer.effectAllowed = "copy"; }}
      title={`${p.description}${p.tags.length ? "  #" + p.tags.join(" #") : ""}  ${p.created.slice(0, 10)}${miss.length ? "  ⚠ " + tr("未登録", "missing") + ": " + miss.join(", ") : ""}`}
      style={{ display: "flex", flexDirection: "column", gap: "var(--nb-space-1)", marginTop: "var(--nb-space-2)" }}>
      {renaming === p.id ? <input autoFocus defaultValue={p.name} style={fld} onBlur={(e) => { renamePatch(p.id, e.target.value); setRenaming(null); }} onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") setRenaming(null); }} />
        : <span onDoubleClick={() => setRenaming(p.id)} style={{ ...fld, display: "flex", alignItems: "center", gap: "var(--nb-space-1)", cursor: "grab", width: "100%", overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis", color: miss.length ? "var(--nb-warn)" : "var(--nb-fg)" }}>{miss.length ? "⚠ " : ""}{p.name}<span style={{ color: "var(--nb-muted)" }}> · {p.nodes.length}</span></span>}
      <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--nb-space-1)" }}>
      <button style={mini} onClick={() => addMine(p)} disabled={miss.length > 0 && miss.length === new Set(p.nodes.map((n) => n.type)).size}>{tr("追加", "Add")}</button>
      <button style={mini} title={tr("ファイルに書き出す（.nbpatch）", "Export to a file (.nbpatch)")} onClick={() => exportMine(p)}>{tr("書出", "Export")}</button>
      <button style={mini} title={tr("削除（保存したパッチだけ。Canvas のノードは残ります）", "Delete this saved patch (nodes on the canvas stay)")} onClick={() => removePatch(p.id)}>×</button></div></div>; })}
    {mine.length === 0 && <div style={{ color: "var(--nb-muted)", marginTop: "var(--nb-space-1)", fontSize: "var(--nb-font-body)" }}>{tr("ノードを選んで名前をつけて保存すると、ここから何度でも追加できます。ダブルクリックで名前を変更", "Select nodes, name them and save; add them from here any time. Double-click a name to rename")}</div>}
  </div>;
  return (
    <div data-testid="library" style={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0 }}>
      <div role="tablist" style={{ display: "flex", flexWrap: "wrap", padding: "var(--nb-space-1) var(--nb-space-2) 0", gap: "var(--nb-space-1)" }}><button role="tab" aria-selected={view === "nodes"} data-testid="lib-tab-nodes" onClick={() => setView("nodes")} style={{ boxSizing: "border-box", height: "var(--nb-ctl-h)", padding: "0 var(--nb-space-3)", cursor: "pointer", font: "inherit", fontWeight: 700, color: view === "nodes" ? "var(--nb-fg)" : "var(--nb-muted)", background: "transparent", border: "none", borderBottom: `calc(var(--nb-border-w) * 2) solid ${view === "nodes" ? "var(--nb-accent)" : "transparent"}`, borderRadius: 0 }}>ノード / Nodes</button><button role="tab" aria-selected={view === "patches"} data-testid="lib-tab-patches" onClick={() => setView("patches")} style={{ boxSizing: "border-box", height: "var(--nb-ctl-h)", padding: "0 var(--nb-space-3)", cursor: "pointer", font: "inherit", fontWeight: 700, color: view === "patches" ? "var(--nb-fg)" : "var(--nb-muted)", background: "transparent", border: "none", borderBottom: `calc(var(--nb-border-w) * 2) solid ${view === "patches" ? "var(--nb-accent)" : "transparent"}`, borderRadius: 0 }}>{`My patches (${mine.length})`}</button></div>
      {view === "nodes" && <>
      <input placeholder="種類を検索 / Filter" value={q} onChange={(e) => setQ(e.target.value)} style={{ boxSizing: "border-box", flexShrink: 0, height: "var(--nb-ctl-h)", margin: "0 var(--nb-space-3) var(--nb-space-2)", padding: "0 var(--nb-space-2)", borderRadius: 6, border: "var(--nb-border-w) solid var(--nb-line)", background: "var(--nb-bg)", color: "var(--nb-fg)" }} />
      {families.length > 1 && <div data-testid="family-filter" style={{ display: "flex", flexWrap: "wrap", gap: "var(--nb-space-1)", padding: "0 var(--nb-space-3) var(--nb-space-2)" }}>
        {families.map((f) => <span key={f.id} role="checkbox" aria-checked={fam === f.id} tabIndex={0} title={tr(`${f.name} だけを表示`, `Show only ${f.name}`)} onClick={() => setFam(fam === f.id ? null : f.id)} onKeyDown={(k) => { if (k.key === "Enter" || k.key === " ") { k.preventDefault(); setFam(fam === f.id ? null : f.id); } }}
          style={{ cursor: "pointer", fontSize: "var(--nb-font-section)", boxSizing: "border-box", height: "var(--nb-ctl-h)", display: "inline-flex", alignItems: "center", gap: "var(--nb-space-1)", padding: "0 var(--nb-space-2)", borderRadius: "var(--nb-radius-lg)", border: `var(--nb-border-w) solid ${fam === f.id ? f.color : "var(--nb-line)"}`, background: fam === f.id ? f.color : "transparent", color: fam === f.id ? "var(--nb-on-band)" : "var(--nb-muted)" }}><span aria-hidden style={{ color: "inherit" }}>{f.icon}</span>{f.name}</span>)}
      </div>}
      </>}
      <div style={{ overflow: "auto", flex: 1 }} role="tree">
        {view === "patches" ? myPatches : <>
        {showFav && section("★ " + tr("お気に入り", "Favourites"), favs, "fav")}
        {!searching && showRecent && section(tr("最近使った", "Recent"), recent, "recent")}
        {tree.children.map((c) => folder(c, 0))}
        {shown.length === 0 && <div style={{ padding: 12, color: "var(--nb-muted)" }}>なし / none</div>}
        </>}
      </div>
      {view === "nodes" && tags.length > 0 && <div data-testid="tag-filter" style={{ display: "flex", flexWrap: "wrap", gap: 4, padding: "var(--nb-space-2) var(--nb-space-3)", borderTop: "var(--nb-border-w) solid var(--nb-line)" }}>
        {tags.map((t) => <span key={t} role="checkbox" aria-checked={tag === t} tabIndex={0} onClick={() => setTag(tag === t ? null : t)} onKeyDown={(k) => { if (k.key === "Enter" || k.key === " ") { k.preventDefault(); setTag(tag === t ? null : t); } }}
          style={{ cursor: "pointer", fontSize: "var(--nb-font-section)", boxSizing: "border-box", height: "var(--nb-ctl-h)", display: "inline-flex", alignItems: "center", padding: "0 var(--nb-space-2)", borderRadius: 10, border: "var(--nb-border-w) solid var(--nb-line)", background: tag === t ? "var(--nb-accent)" : "transparent", color: tag === t ? "var(--nb-on-accent)" : "var(--nb-muted)" }}>#{t}</span>)}
      </div>}
    </div>
  );
}
