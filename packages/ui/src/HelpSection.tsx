import type { Graph, HelpExample, Registry } from "../../core/src";
import type { History } from "./NodeCanvas";
import { pasteClip } from "./clipboard";
import { tr } from "./i18n";

/** Put an example graph on the canvas (to the right of what is there) as ONE undo step. Returns the new node ids. */
export function insertExample(graph: Graph, history: History, ex: HelpExample): string[] {
  const xs = graph.nodes.map((n) => n.pos[0]); const ys = graph.nodes.map((n) => n.pos[1]);
  const at: [number, number] = graph.nodes.length ? [Math.max(...xs) + 280, Math.min(...ys)] : [0, 0];
  const x0 = Math.min(...ex.nodes.map((n) => n.pos[0])), y0 = Math.min(...ex.nodes.map((n) => n.pos[1]));
  return pasteClip(graph, history, { nodes: ex.nodes.map((n) => ({ id: n.id, type: n.type, pos: n.pos, params: { ...(n.params ?? {}) } })), edges: ex.edges.map((e) => ({ from: [...e.from] as [string, string], to: [...e.to] as [string, string] })) } as never, [at[0] - x0, at[1] - y0]);
}

/** "Help" part of the Inspector: what the node is, what its ports mean, and example graphs with an "add to canvas" button each. */
export function HelpSection({ type, graph, registry, history, onChange, onSelect }: { type: string; graph: Graph; registry: Registry; history: History; onChange(): void; onSelect?(ids: string[]): void }) {
  const help = registry.nodeTypes.get(type)?.help; if (!help) return null;
  const pick = (t: string) => { const [ja, en] = t.split(" / "); return en ? tr(ja, en) : t; };
  const box = { padding: "var(--nb-space-3)", borderTop: "var(--nb-border-w) solid var(--nb-line)", color: "var(--nb-fg)", fontSize: "var(--nb-font-body)" } as const;
  return <div data-testid="node-help" style={box}>
    <div style={{ fontWeight: 700, marginBottom: "var(--nb-space-2)" }}>Help</div>
    <div style={{ lineHeight: 1.5 }}>{pick(help.summary)}</div>
    {help.ports && <div style={{ marginTop: "var(--nb-space-2)", display: "grid", gridTemplateColumns: "var(--nb-label-min) 1fr", columnGap: "var(--nb-space-2)", rowGap: "var(--nb-space-1)" }}>
      {Object.entries(help.ports).map(([k, v]) => <span key={k} style={{ display: "contents" }}><span style={{ color: "var(--nb-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{k}</span><span>{pick(v)}</span></span>)}</div>}
    {help.notes && <div style={{ marginTop: "var(--nb-space-2)", color: "var(--nb-muted)", lineHeight: 1.5 }}>{pick(help.notes)}</div>}
    {(help.examples ?? []).map((ex, i) => <div key={i} data-testid="help-example" style={{ marginTop: "var(--nb-space-3)", display: "grid", gridTemplateColumns: "1fr auto", alignItems: "center", columnGap: "var(--nb-space-2)" }}>
      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={pick(ex.title)}>{pick(ex.title)}<span style={{ color: "var(--nb-muted)" }}> · {ex.nodes.length}</span></span>
      <button data-testid="help-insert" onClick={() => { const ids = insertExample(graph, history, ex); onSelect?.(ids); onChange(); window.dispatchEvent(new Event("nodebase:fit-view")); }}
        style={{ height: "var(--nb-ctl-h)", padding: "0 var(--nb-space-3)", cursor: "pointer", color: "var(--nb-fg)", background: "transparent", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: "var(--nb-radius)", whiteSpace: "nowrap" }}>{tr("Canvas に追加", "Add to canvas")}</button></div>)}
  </div>;
}
