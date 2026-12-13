import { useEffect, useMemo, useRef, useState } from "react";
import { typesCompatible } from "../../core/src";
import type { Graph, Registry } from "../../core/src";
import type { History, AddFrom } from "./NodeCanvas";
import { catalog, matches, recentStore, rememberRecent, favorites } from "./nodeCatalog";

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

/** Search box listing every registered node type (plugins add to this list). */
const recent = (): string[] => recentStore.get();
const remember = (t: string) => rememberRecent(t);

export function AddNodeMenu({ graph, registry, history, at, screen, onClose, onChange, from }: {
  graph: Graph; registry: Registry; history: History; at: { x: number; y: number }; screen: { x: number; y: number }; onClose(): void; onChange(): void; from?: AddFrom;
}) {
  const [q, setQ] = useState(""); const [hi, setHi] = useState(0);
  const all = useMemo(() => [...registry.nodeTypes.keys(), ...(graph.groups as { id: string }[]).map((g) => `group:${g.id}`)].sort(), [registry, graph.groups.length]);
  // flat list in display order: "recent" first (only while not searching), then one block per category (the part before the first dot)
  // when opened by dragging a line from a port: the port's type, and which new ports would accept / feed it
  const srcPort = useMemo(() => { if (!from) return null; const n = graph.nodes.find((x) => x.id === from.nodeId); const d = n && registry.nodeTypes.get(n.type); if (!n || !d) return null; return (from.side === "out" ? d.outputs(n.params) : d.inputs(n.params)).find((p) => p.name === from.port) ?? null; }, [from]);
  const newPorts = (type: string, params: Record<string, unknown>) => { const d = registry.nodeTypes.get(type); if (!d || !srcPort || !from) return []; const list = from.side === "out" ? d.inputs(params) : d.outputs(params); return list.filter((p) => (from.side === "out" ? typesCompatible(registry, srcPort.type, p.type) : typesCompatible(registry, p.type, srcPort.type))); };
  const defaults = (type: string) => { const d = registry.nodeTypes.get(type); return d ? Object.fromEntries(d.params.map((p) => [p.name, p.default])) : {}; };
  const fits = (type: string) => !from || !srcPort ? true : newPorts(type, defaults(type)).length > 0;
  const rows = useMemo(() => {
    const cat = catalog(graph, registry); const byType = new Map(cat.map((e) => [e.type, e]));
    const f = cat.filter((e) => matches(e, q) && fits(e.type)).map((e) => e.type);
    const out: { head?: string; type?: string }[] = [];
    if (!q) {
      const fav = favorites.get().filter((t) => all.includes(t)); if (fav.length) { out.push({ head: "★ お気に入り / Favourites" }); fav.forEach((type) => out.push({ type })); }
      const r = recent().filter((t) => all.includes(t)); if (r.length) { out.push({ head: "最近使った / Recent" }); r.forEach((type) => out.push({ type })); }
    }
    const cats = new Map<string, string[]>(); for (const t of f) { const k = byType.get(t)?.path.join(" / ") ?? "Other"; (cats.get(k) ?? cats.set(k, []).get(k)!).push(t); }
    for (const [k, list] of cats) { out.push({ head: k }); list.forEach((type) => out.push({ type })); }
    return out;
  }, [all, q]);
  const items = rows.filter((r) => r.type).map((r) => r.type!);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { const d = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node)) onClose(); }; document.addEventListener("pointerdown", d, true); return () => document.removeEventListener("pointerdown", d, true); }, [onClose]);
  useEffect(() => { setHi(0); }, [q]);
  useEffect(() => { box.current?.querySelector("[data-hi=true]")?.scrollIntoView({ block: "nearest" }); }, [hi]);
  const add = (type: string) => {
    const def = registry.nodeTypes.get(type);
    const params = def ? Object.fromEntries(def.params.map((p) => [p.name, p.default])) : {};
    const id = nextId(graph, type);
    history.batch("addNode", () => {
      history.addNode({ id, type, pos: freePos(graph, at.x, at.y), params });
      // dragged from a port: connect to the first port of the new node that fits
      const p = from && srcPort ? newPorts(type, params)[0] : undefined;
      if (from && p) history.connect(from.side === "out" ? { from: [from.nodeId, from.port], to: [id, p.name] } : { from: [id, p.name], to: [from.nodeId, from.port] });
    });
    remember(type); onChange(); onClose();
  };
  let n = -1;
  return (
    <div ref={box} role="dialog" aria-label={from ? "つなぐノードを選ぶ / Pick a node to connect" : "ノードを追加 / Add node"} style={{ position: "absolute", left: screen.x, top: screen.y + 44, width: 260, maxHeight: 320, overflow: "auto", background: "var(--nb-panel)", color: "var(--nb-fg)", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: 8, zIndex: 10 }}>
      <input autoFocus placeholder="検索 / Search" value={q} onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") onClose();
          else if (e.key === "ArrowDown") { e.preventDefault(); setHi((h) => Math.min(items.length - 1, h + 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(0, h - 1)); }
          else if (e.key === "Enter" && items[hi]) add(items[hi]);
        }}
        style={{ width: "100%", boxSizing: "border-box", padding: 8, background: "var(--nb-bg)", color: "var(--nb-fg)", border: "none", borderBottom: "var(--nb-border-w) solid var(--nb-line)", position: "sticky", top: 0 }} />
      {rows.map((r, i) => {
        if (r.head) return <div key={"h" + i} style={{ padding: "var(--nb-space-2) var(--nb-space-3) var(--nb-space-1)", fontSize: 11, textTransform: "uppercase", color: "var(--nb-muted)" }}>{r.head}</div>;
        n++; const sel = n === hi; const t = r.type!;
        return <button key={t + i} data-hi={sel} aria-selected={sel} onMouseEnter={() => setHi(items.indexOf(t))} onClick={() => add(t)} style={{ display: "block", width: "100%", textAlign: "left", padding: "var(--nb-space-2) var(--nb-space-3)", background: sel ? "var(--nb-accent)" : "none", border: "none", color: sel ? "var(--nb-on-accent)" : "var(--nb-fg)", cursor: "pointer" }}>{t}</button>;
      })}
      {items.length === 0 && <div style={{ padding: 10, color: "var(--nb-muted)" }}>なし / none</div>}
    </div>
  );
}
