import { tr, useLang } from "./i18n";
import { groupPorts, type Graph, type HostEvent, type Registry } from "../../core/src";

export interface DebugInfo { ticks: number; lastMs: number; avgMs: number; running: boolean; nodeCount: number }
const fmt = (v: unknown): string => {
  if (v instanceof Float32Array) return v.length === 1 ? v[0].toFixed(3) : `[${v.length}] ` + Array.from(v.slice(0, 6)).map((x) => x.toFixed(2)).join(", ") + (v.length > 6 ? " …" : "");
  if (typeof v === "number") return v.toFixed(3);
  return v === undefined ? "–" : String(v);
};

/** Live view of every node output, tick statistics and the host event log. */
export function DebugPanel({ graph, registry, output, info, log, errors }: { graph: Graph; registry: Registry; output(id: string, port: string): unknown; info: DebugInfo; log: HostEvent[]; errors?: Map<string, string> }) {
  useLang();
  return (
    <div data-testid="debug-panel" style={{ fontFamily: "ui-monospace, monospace", fontSize: "var(--nb-font-body)", color: "var(--nb-fg)", padding: 8 }}>
      <div data-testid="debug-ticks">tick {info.ticks} ／ {info.lastMs.toFixed(2)} ms{tr(`（平均 ${info.avgMs.toFixed(2)}）／ ${info.running ? "実行中" : "停止"} ／ ノード ${info.nodeCount}`, ` (avg ${info.avgMs.toFixed(2)}) / ${info.running ? "running" : "stopped"} / ${info.nodeCount} nodes`)}</div>
      <div style={{ marginTop: 6, color: "var(--nb-muted)" }}>出力 / outputs</div>
      {graph.nodes.map((n) => { const def = registry.nodeTypes.get(n.type); const outs = def ? def.outputs(n.params) : (groupPorts(graph, n.type)?.outputs ?? []).map((name) => ({ name }));
        return <div key={n.id} data-debug-node={n.id} style={{ borderTop: "var(--nb-border-w) solid var(--nb-line)", padding: "var(--nb-space-1) 0" }}>
          <b>{n.id}</b> <span style={{ color: "var(--nb-muted)" }}>{n.type}</span>
          {errors?.get(n.id) && <div data-testid="node-error" style={{ color: "var(--nb-warn)" }}>⚠ {errors.get(n.id)}</div>}
          {outs.map((p) => <div key={p.name} style={{ paddingLeft: 10 }}>{p.name}: {fmt(output(n.id, p.name))}</div>)}
        </div>; })}
      <div style={{ marginTop: 6, color: "var(--nb-muted)" }}>イベント / events</div>
      <div data-testid="debug-log" style={{ whiteSpace: "pre-wrap", maxHeight: 120, overflow: "auto" }}>{log.slice(-30).map((e) => JSON.stringify(e).slice(0, 120)).join("\n") || tr("（なし）", "(none)")}</div>
    </div>
  );
}
