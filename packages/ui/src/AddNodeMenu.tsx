import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { typesCompatible } from "../../core/src";
import type { Graph, Registry } from "../../core/src";
import type { History, AddFrom, Placing, PlaceOpts } from "./NodeCanvas";
import { catalog, matches, type CatalogEntry, recentStore, rememberRecent, favorites } from "./nodeCatalog";

/** A position near (x, y) where a new node does not sit on top of an existing one (node boxes are about 200 x 210 at most). */
export function freePos(graph: Graph, x: number, y: number): [number, number] {
  const hit = (px: number, py: number) => graph.nodes.some((n) => Math.abs(n.pos[0] - px) < 200 && Math.abs(n.pos[1] - py) < 210);
  // nearest free spot first (all directions), so the node stays where the user is looking
  const cand: [number, number][] = []; for (let i = -12; i <= 12; i++) for (let j = -12; j <= 12; j++) cand.push([i * 50, j * 50]);
  cand.sort((p, q) => Math.hypot(p[0], p[1]) - Math.hypot(q[0], q[1]));
  for (const [dx, dy] of cand) if (!hit(x + dx, y + dy)) return [x + dx, y + dy];
  return [x, y];
}
export function nextId(graph: Graph, type: string): string {
  const base = type.split(".").pop() ?? "node";
  let i = 1; while (graph.nodes.some((n) => n.id === `${base}${i}`)) i++;
  return `${base}${i}`;
}

/** Add a node at `pos` in one Undo step. Dragged from a port: connect to the first port that fits. Dropped on a line: insert it between the line's ends. */
export function placeNode(graph: Graph, registry: Registry, history: History, type: string, pos: [number, number], opts: PlaceOpts = {}): string {
  const def = registry.nodeTypes.get(type);
  const params = def ? Object.fromEntries(def.params.map((p) => [p.name, p.default])) : {};
  const id = nextId(graph, type);
  const port = (nodeId: string, name: string, side: "in" | "out") => { const n = graph.nodes.find((x) => x.id === nodeId); const d = n && registry.nodeTypes.get(n.type); return d && n ? (side === "in" ? d.inputs(n.params) : d.outputs(n.params)).find((p) => p.name === name) : undefined; };
  history.batch("addNode", () => {
    history.addNode({ id, type, pos, params });
    if (!def) return;
    if (opts.from) {
      const sp = port(opts.from.nodeId, opts.from.port, opts.from.side === "out" ? "out" : "in");
      const p = sp && (opts.from.side === "out" ? def.inputs(params).find((q) => typesCompatible(registry, sp.type, q.type)) : def.outputs(params).find((q) => typesCompatible(registry, q.type, sp.type)));
      if (p) history.connect(opts.from.side === "out" ? { from: [opts.from.nodeId, opts.from.port], to: [id, p.name] } : { from: [id, p.name], to: [opts.from.nodeId, opts.from.port] });
    } else if (opts.edge) {
      const a = port(opts.edge.from[0], opts.edge.from[1], "out"), b = port(opts.edge.to[0], opts.edge.to[1], "in");
      const inp = a && def.inputs(params).find((q) => typesCompatible(registry, a.type, q.type)), out = b && def.outputs(params).find((q) => typesCompatible(registry, q.type, b.type));
      if (inp && out) { history.disconnect({ from: opts.edge.from, to: opts.edge.to }); history.connect({ from: opts.edge.from, to: [id, inp.name] }); history.connect({ from: [id, out.name], to: opts.edge.to }); }
    }
  });
  return id;
}

/** The part of `t` that matches the typed text, in bold. */
function highlight(t: string, q: string): ReactNode { const s = q.trim().toLowerCase(); const i = s ? t.toLowerCase().indexOf(s) : -1; return i < 0 ? t : <>{t.slice(0, i)}<b>{t.slice(i, i + s.length)}</b>{t.slice(i + s.length)}</>; }

/** Search box listing every registered node type (plugins add to this list). */
const recent = (): string[] => recentStore.get();
const remember = (t: string) => rememberRecent(t);

export function AddNodeMenu({ graph, registry, history, at, screen, onClose, onChange, from, onPlace, initialQuery }: {
  graph: Graph; registry: Registry; history: History; at: { x: number; y: number }; screen: { x: number; y: number }; onClose(): void; onChange(): void; from?: AddFrom; onPlace?(p: Placing): void; initialQuery?: string;
}) {
  const [q, setQ] = useState(initialQuery ?? ""); const [hi, setHi] = useState(0);
  const all = useMemo(() => [...registry.nodeTypes.keys(), ...(graph.groups as { id: string }[]).map((g) => `group:${g.id}`)].sort(), [registry, graph.groups.length]);
  // flat list in display order: "recent" first (only while not searching), then one block per category (the part before the first dot)
  // when opened by dragging a line from a port: the port's type, and which new ports would accept / feed it
  const srcPort = useMemo(() => { if (!from) return null; const n = graph.nodes.find((x) => x.id === from.nodeId); const d = n && registry.nodeTypes.get(n.type); if (!n || !d) return null; return (from.side === "out" ? d.outputs(n.params) : d.inputs(n.params)).find((p) => p.name === from.port) ?? null; }, [from]);
  const newPorts = (type: string, params: Record<string, unknown>) => { const d = registry.nodeTypes.get(type); if (!d || !srcPort || !from) return []; const list = from.side === "out" ? d.inputs(params) : d.outputs(params); return list.filter((p) => (from.side === "out" ? typesCompatible(registry, srcPort.type, p.type) : typesCompatible(registry, p.type, srcPort.type))); };
  const defaults = (type: string) => { const d = registry.nodeTypes.get(type); return d ? Object.fromEntries(d.params.map((p) => [p.name, p.default])) : {}; };
  const fits = (type: string) => !from || !srcPort ? true : newPorts(type, defaults(type)).length > 0;
  const rows = useMemo((): { head?: string; type?: string; why?: string }[] => {
    const cat = catalog(graph, registry); const byType = new Map(cat.map((e) => [e.type, e]));
    // typed search matches the name only (not tags or category), so the result always agrees with what was typed
    const nameHit = (e: CatalogEntry) => { const t = q.trim().toLowerCase(); return [e.name, e.type].some((x) => x.toLowerCase().includes(t)); };
    const f = cat.filter((e) => (q.trim() ? nameHit(e) : matches(e, q)) && fits(e.type)).map((e) => e.type);
    // typed: entries whose name does not match but a tag or the category does (listed below the name matches, with the reason)
    const tagWhy = (e: CatalogEntry) => { const t = q.trim().toLowerCase(); return [...e.tags, ...e.path].find((x) => x.toLowerCase().includes(t)); };
    const out: { head?: string; type?: string; why?: string }[] = [];
    if (!q) {
      const fav = favorites.get().filter((t) => all.includes(t)); if (fav.length) { out.push({ head: "★ お気に入り / Favourites" }); fav.forEach((type) => out.push({ type })); }
      const r = recent().filter((t) => all.includes(t)); if (r.length) { out.push({ head: "最近使った / Recent" }); r.forEach((type) => out.push({ type })); }
    }
    if (q.trim()) { // typed: one list, best match first (name starts with it, then a word starts with it, then it is somewhere in the name, then only tags / category)
      const s = q.trim().toLowerCase();
      const score = (e: CatalogEntry) => { const names = [e.name.toLowerCase(), e.type.toLowerCase(), (e.type.split(".").pop() ?? "").toLowerCase()]; if (names.some((n) => n.startsWith(s))) return 0; if (names.some((n) => n.split(/[\s._\-/]+/).some((w) => w.startsWith(s)))) return 1; if (names.some((n) => n.includes(s))) return 2; return 3; };
      const ranked = f.map((t) => byType.get(t)!).sort((a, b) => score(a) - score(b) || a.type.localeCompare(b.type));
      const res: { head?: string; type?: string; why?: string }[] = ranked.map((e) => ({ type: e.type }));
      const names = new Set(f);
      const other = cat.filter((e) => !names.has(e.type) && fits(e.type) && tagWhy(e)).sort((a, b) => a.path.join("/").localeCompare(b.path.join("/")) || a.name.localeCompare(b.name));
      if (other.length) { res.push({ head: "タグ・分類の一致 / Tag & category matches" }); other.forEach((e) => res.push({ type: e.type, why: tagWhy(e) })); }
      return res;
    }
    const cats = new Map<string, string[]>(); for (const t of f) { const k = byType.get(t)?.path.join(" / ") ?? "Other"; (cats.get(k) ?? cats.set(k, []).get(k)!).push(t); }
    for (const [k, list] of cats) { out.push({ head: k }); list.forEach((type) => out.push({ type })); }
    return out;
  }, [all, q]);
  const items = rows.filter((r) => r.type).map((r) => r.type!);
  const box = useRef<HTMLDivElement>(null);
  // keep the menu inside the canvas: near the bottom or the right edge it moves up / left, and its height shrinks so the list scrolls
  const [pos, setPos] = useState<{ left: number; top: number; maxH: number }>({ left: screen.x, top: screen.y + 44, maxH: 320 });
  useLayoutEffect(() => {
    const el = box.current, par = el?.offsetParent as HTMLElement | null; if (!el || !par) return;
    const ph = par.clientHeight, pw = par.clientWidth; const maxH = Math.max(120, Math.min(320, ph - 8));
    const h = Math.min(el.scrollHeight, maxH);
    setPos({ left: Math.max(4, Math.min(screen.x, pw - el.offsetWidth - 4)), top: Math.max(4, Math.min(screen.y + 44, ph - h - 4)), maxH });
  }, [rows.length, screen.x, screen.y]);
  useEffect(() => { const d = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node)) onClose(); }; document.addEventListener("pointerdown", d, true); return () => document.removeEventListener("pointerdown", d, true); }, [onClose]);
  useEffect(() => { setHi(0); }, [q]);
  useEffect(() => { box.current?.querySelector("[data-hi=true]")?.scrollIntoView({ block: "nearest" }); }, [hi]);
  const add = (type: string) => {
    remember(type);
    // the node follows the pointer until it is placed (Blender style); without a canvas to place on, add it right away
    if (onPlace) { onPlace({ type, from, screen }); onClose(); return; }
    placeNode(graph, registry, history, type, freePos(graph, at.x, at.y), { from });
    onChange(); onClose();
  };
  let n = -1;
  return (
    <div ref={box} role="dialog" aria-label={from ? "つなぐノードを選ぶ / Pick a node to connect" : "ノードを追加 / Add node"} style={{ position: "absolute", left: pos.left, top: pos.top, width: 260, maxHeight: pos.maxH, overflow: "auto", background: "var(--nb-panel)", color: "var(--nb-fg)", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: 8, zIndex: 10 }}>
      <input autoFocus placeholder="検索 / Search" value={q} onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") onClose();
          else if (e.key === "ArrowDown") { e.preventDefault(); setHi((h) => Math.min(items.length - 1, h + 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(0, h - 1)); }
          else if (e.key === "Enter" && items[hi]) add(items[hi]);
        }}
        style={{ width: "100%", boxSizing: "border-box", padding: 8, background: "var(--nb-bg)", color: "var(--nb-fg)", border: "none", borderBottom: "var(--nb-border-w) solid var(--nb-line)", position: "sticky", top: 0 }} />
      {rows.map((r, i) => {
        if (r.head) return <div key={"h" + i} data-testid={r.head.startsWith("タグ") ? "tag-section" : undefined} style={{ padding: "var(--nb-space-2) var(--nb-space-3) var(--nb-space-1)", fontSize: "var(--nb-font-section)", textTransform: "uppercase", color: "var(--nb-muted)" }}>{r.head}</div>;
        n++; const sel = n === hi; const t = r.type!;
        return <button key={t + i} data-hi={sel} aria-selected={sel} onMouseEnter={() => setHi(items.indexOf(t))} onClick={() => add(t)} style={{ display: "block", width: "100%", textAlign: "left", padding: "var(--nb-space-2) var(--nb-space-3)", background: sel ? "var(--nb-accent)" : "none", border: "none", color: sel ? "var(--nb-on-accent)" : "var(--nb-fg)", cursor: "pointer" }}>{highlight(t, q)}{r.why && <span style={{ float: "right", marginLeft: "var(--nb-space-2)", opacity: 0.7, fontSize: "var(--nb-font-section)" }}>{highlight(r.why, q)}</span>}</button>;
      })}
      {items.length === 0 && <div style={{ padding: 10, color: "var(--nb-muted)" }}>なし / none</div>}
    </div>
  );
}
