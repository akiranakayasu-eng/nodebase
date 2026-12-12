import type { DebugInfo } from "./DebugPanel";

export const SCOPE_LEN = 300;
/** Bottom panel: time ruler and a scope of the selected node's first output (mean of the bundle) over the last ~7 s. */
export function Scope({ values, label, info, fill }: { values: number[][]; label: string; info: DebugInfo; fill?: boolean }) {
  const W = 900, H = 90;
  const flat = values.flat(); const lo = Math.min(...flat, 0), hi = Math.max(...flat, 1e-9), span = hi - lo || 1;
  const chs = values[0]?.length ?? 0;
  const line = (c: number) => values.map((row, i) => `${(i / (SCOPE_LEN - 1)) * W},${H - 6 - ((row[c] - lo) / span) * (H - 12)}`).join(" ");
  const sec = info.ticks / 44;
  return (
    <div data-testid="scope" style={{ padding: "6px 12px", color: "var(--nb-fg)", ...(fill ? { height: "100%", boxSizing: "border-box", display: "flex", flexDirection: "column" } : {}) }}>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
        <b>タイムライン / スコープ</b><span data-testid="scope-time">{sec.toFixed(2)} s ／ {label || "ノードを選ぶと波形が出ます / select a node"}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ width: "100%", ...(fill ? { flex: 1, minHeight: 20 } : { height: 100 }), display: "block", background: "var(--nb-bg)", borderRadius: 8, marginTop: 4 }}>
        {[0.25, 0.5, 0.75].map((f) => <line key={f} x1={0} x2={W} y1={H * f} y2={H * f} stroke="var(--nb-line)" strokeWidth={1} />)}
        {Array.from({ length: chs }, (_, c) => <polyline key={c} data-testid="scope-trace" points={line(c)} fill="none" stroke="var(--nb-accent)" strokeOpacity={chs === 1 ? 1 : 0.35 + 0.65 / (c + 1)} strokeWidth={chs === 1 ? 2 : 1.5} vectorEffect="non-scaling-stroke" />)}
        <line x1={W - 1} x2={W - 1} y1={0} y2={H} stroke="var(--nb-fg)" strokeWidth={2} />
      </svg>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "var(--nb-muted)" }}><span>-6.8 s</span><span>{lo.toFixed(2)} … {hi.toFixed(2)}（{chs} ch、先頭 8 本）</span><span>now</span></div>
    </div>
  );
}
