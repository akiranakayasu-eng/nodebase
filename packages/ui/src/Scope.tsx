import type { DebugInfo } from "./DebugPanel";

export const SCOPE_LEN = 300;
/** Bottom panel: time ruler and a scope of the selected node's first output (mean of the bundle) over the last ~7 s. */
export function Scope({ values, label, info }: { values: number[]; label: string; info: DebugInfo }) {
  const W = 900, H = 90;
  const lo = Math.min(...values, 0), hi = Math.max(...values, 1e-9), span = hi - lo || 1;
  const pts = values.map((v, i) => `${(i / (SCOPE_LEN - 1)) * W},${H - 6 - ((v - lo) / span) * (H - 12)}`).join(" ");
  const sec = info.ticks / 44;
  return (
    <div data-testid="scope" style={{ padding: "6px 12px", color: "var(--nb-fg)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
        <b>タイムライン / スコープ</b><span data-testid="scope-time">{sec.toFixed(2)} s ／ {label || "ノードを選ぶと波形が出ます / select a node"}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ width: "100%", height: 100, display: "block", background: "var(--nb-bg)", borderRadius: 8, marginTop: 4 }}>
        {[0.25, 0.5, 0.75].map((f) => <line key={f} x1={0} x2={W} y1={H * f} y2={H * f} stroke="var(--nb-line)" strokeWidth={1} />)}
        <polyline points={pts} fill="none" stroke="var(--nb-accent)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
        <line x1={W - 1} x2={W - 1} y1={0} y2={H} stroke="var(--nb-fg)" strokeWidth={2} />
      </svg>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "var(--nb-muted)" }}><span>-6.8 s</span><span>{lo.toFixed(2)} … {hi.toFixed(2)}</span><span>now</span></div>
    </div>
  );
}
