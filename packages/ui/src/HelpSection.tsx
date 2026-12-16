import { useEffect, useState } from "react";
import { pinnedParams } from "./nodeParams";
import { createEngine, SCHEMA_VERSION, type Graph, type HelpExample, type Registry } from "../../core/src";
import type { History } from "./NodeCanvas";
import { pasteClip } from "./clipboard";
import { tr } from "./i18n";

/** Put an example graph on the canvas (to the right of what is there) as ONE undo step. Returns the new node ids. */
export function insertExample(graph: Graph, history: History, ex: HelpExample, where?: [number, number]): string[] {
  const xs = graph.nodes.map((n) => n.pos[0]); const ys = graph.nodes.map((n) => n.pos[1]);
  const at: [number, number] = where ?? (graph.nodes.length ? [Math.max(...xs) + 280, Math.min(...ys)] : [0, 0]);
  const x0 = Math.min(...ex.nodes.map((n) => n.pos[0])), y0 = Math.min(...ex.nodes.map((n) => n.pos[1]));
  return pasteClip(graph, history, { nodes: ex.nodes.map((n) => ({ id: n.id, type: n.type, pos: n.pos, params: { ...(n.params ?? {}) } })), edges: ex.edges.map((e) => ({ from: [...e.from] as [string, string], to: [...e.to] as [string, string] })) } as never, [at[0] - x0, at[1] - y0]);
}

/** Runs ONE example on its own (a separate engine; the real graph is never touched) and shows what each node outputs, so a patch can be tried before it is added. Rows have a fixed height so nothing moves while the numbers change. */
function TryExample({ ex, registry }: { ex: HelpExample; registry: Registry }) {
  const [rows, setRows] = useState<{ key: string; v: string }[]>([]);
  // the example's own copy of the values: changing them here never touches the real graph
  const [vals, setVals] = useState<Record<string, number | boolean>>({});
  const fields = ex.nodes.flatMap((n) => pinnedParams(registry.nodeTypes.get(n.type), n.params ?? {}).map((pd) => ({ key: `${n.id}.${pd.name}`, id: n.id, name: pd.name, def: (n.params?.[pd.name] ?? pd.default) as number | boolean, min: pd.min, max: pd.max })));
  const valsKey = JSON.stringify(vals);
  useEffect(() => {
    let eng: ReturnType<typeof createEngine>;
    const nodes = ex.nodes.map((n) => ({ id: n.id, type: n.type, pos: n.pos, params: { ...(n.params ?? {}), ...Object.fromEntries(Object.entries(vals).filter(([k]) => k.startsWith(`${n.id}.`)).map(([k, v]) => [k.slice(n.id.length + 1), v])) } }));
    try { eng = createEngine({ schemaVersion: SCHEMA_VERSION, plugins: [], nodes, edges: ex.edges, groups: [], assets: [] } as unknown as Graph, registry, { dt: 1 / 20, seed: 1 }); } catch { setRows([{ key: "error", v: "—" }]); return; }
    const outs = ex.nodes.flatMap((n) => (registry.nodeTypes.get(n.type)?.outputs(n.params ?? {}) ?? []).map((q) => ({ id: n.id, port: q.name })));
    const h = setInterval(() => { eng.tick(); setRows(outs.map((o) => { const v = eng.output(o.id, o.port); const a = v instanceof Float32Array ? Array.from(v.slice(0, 4)) : typeof v === "number" ? [v] : []; return { key: `${o.id}.${o.port}`, v: a.map((x) => x.toFixed(3).padStart(7)).join(" ") + (v instanceof Float32Array && v.length > 4 ? " …" : "") }; })); }, 50);
    return () => clearInterval(h);
  }, [ex, registry, valsKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const rowBox = { display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", columnGap: "var(--nb-space-2)", height: "var(--nb-ctl-h)", alignItems: "center" } as const;
  const inp = { boxSizing: "border-box", width: "100%", minWidth: 0, height: "calc(100% - var(--nb-space-1))", padding: "0 var(--nb-space-1)", textAlign: "right", fontVariantNumeric: "tabular-nums", fontSize: "inherit", color: "var(--nb-fg)", background: "var(--nb-bg)", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: "var(--nb-radius-sm)" } as const;
  return <div data-testid="help-try" style={{ gridColumn: "1 / -1", marginTop: "var(--nb-space-1)", padding: "var(--nb-space-2)", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: "var(--nb-radius)", fontFamily: "ui-monospace, monospace", fontSize: "var(--nb-font-small)" }}>
    {fields.map((f) => <div key={f.key} data-testid="help-try-field" style={rowBox}><span style={{ color: "var(--nb-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={f.key}>{f.key}</span>
      {typeof f.def === "boolean" ? <input type="checkbox" aria-label={f.key} checked={(vals[f.key] ?? f.def) as boolean} onChange={(e) => setVals({ ...vals, [f.key]: e.target.checked })} style={{ justifySelf: "end", margin: 0 }} />
        : <input type="number" aria-label={f.key} value={(vals[f.key] ?? f.def) as number} min={f.min} max={f.max} step={0.1} onChange={(e) => { const v = Number(e.target.value); if (e.target.value !== "" && Number.isFinite(v)) setVals({ ...vals, [f.key]: v }); }} style={inp} />}</div>)}
    {fields.length > 0 && <div style={{ borderTop: "var(--nb-border-w) solid var(--nb-line)", margin: "var(--nb-space-1) 0" }} />}
    {rows.map((r) => <div key={r.key} style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto", columnGap: "var(--nb-space-2)", height: "var(--nb-ctl-h)", alignItems: "center", fontVariantNumeric: "tabular-nums" }}><span style={{ color: "var(--nb-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.key}</span><span style={{ whiteSpace: "pre" }}>{r.v}</span></div>)}
    <div style={{ color: "var(--nb-muted)", marginTop: "var(--nb-space-1)" }}>{tr("上の値を変えると結果が変わります。この例だけを別に動かしていて、本体のグラフには影響しません", "Change a value above and the result follows. This example runs on its own; your graph is not touched")}</div></div>;
}

/** "Help" part of the Inspector: what the node is, what its ports mean, and example graphs with an "add to canvas" button each. */
export function HelpSection({ type, graph, registry, history, onChange, onSelect }: { type: string; graph: Graph; registry: Registry; history: History; onChange(): void; onSelect?(ids: string[]): void }) {
  const [trying, setTrying] = useState<number | null>(null);
  const help = registry.nodeTypes.get(type)?.help; if (!help) return null;
  const pick = (t: string) => { const [ja, en] = t.split(" / "); return en ? tr(ja, en) : t; };
  const box = { padding: "var(--nb-space-3)", borderTop: "var(--nb-border-w) solid var(--nb-line)", color: "var(--nb-fg)", fontSize: "var(--nb-font-body)" } as const;
  return <div data-testid="node-help" style={box}>
    <div style={{ fontWeight: 700, marginBottom: "var(--nb-space-2)" }}>Help</div>
    <div style={{ lineHeight: 1.5 }}>{pick(help.summary)}</div>
    {help.ports && <div style={{ marginTop: "var(--nb-space-2)", display: "grid", gridTemplateColumns: "var(--nb-label-min) 1fr", columnGap: "var(--nb-space-2)", rowGap: "var(--nb-space-1)" }}>
      {Object.entries(help.ports).map(([k, v]) => <span key={k} style={{ display: "contents" }}><span style={{ color: "var(--nb-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{k}</span><span>{pick(v)}</span></span>)}</div>}
    {help.notes && <div style={{ marginTop: "var(--nb-space-2)", color: "var(--nb-muted)", lineHeight: 1.5 }}>{pick(help.notes)}</div>}
    {(help.examples ?? []).map((ex, i) => <div key={i} data-testid="help-example" draggable onDragStart={(ev) => { ev.dataTransfer.setData("application/x-nodebase-patch", JSON.stringify(ex)); ev.dataTransfer.effectAllowed = "copy"; }} title={tr("Canvas へドラッグして追加できます", "Drag onto the canvas to add")} style={{ marginTop: "var(--nb-space-3)", display: "grid", gridTemplateColumns: "1fr auto auto", alignItems: "center", columnGap: "var(--nb-space-2)" }}>
      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={pick(ex.title)}>{pick(ex.title)}<span style={{ color: "var(--nb-muted)" }}> · {ex.nodes.length}</span></span>
      <button data-testid="help-try-btn" aria-pressed={trying === i} onClick={() => setTrying(trying === i ? null : i)} style={{ height: "var(--nb-ctl-h)", padding: "0 var(--nb-space-3)", cursor: "pointer", color: trying === i ? "var(--nb-on-accent)" : "var(--nb-fg)", background: trying === i ? "var(--nb-accent)" : "transparent", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: "var(--nb-radius)", whiteSpace: "nowrap" }}>{tr("試す", "Try")}</button>
      <button data-testid="help-insert" onClick={() => { const ids = insertExample(graph, history, ex); onSelect?.(ids); onChange(); window.dispatchEvent(new Event("nodebase:fit-view")); }}
        style={{ height: "var(--nb-ctl-h)", padding: "0 var(--nb-space-3)", cursor: "pointer", color: "var(--nb-fg)", background: "transparent", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: "var(--nb-radius)", whiteSpace: "nowrap" }}>{tr("Canvas に追加", "Add to canvas")}</button>{trying === i && <TryExample ex={ex} registry={registry} />}</div>)}
  </div>;
}
