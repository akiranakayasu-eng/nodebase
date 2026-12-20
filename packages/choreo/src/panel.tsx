// The Choreo panel: features of the loaded takes as stacked traces on one real-seconds axis, a playhead you click to move, and a read-out.
// Fixed layout: every row has a fixed height, the message line is always there, values use MonoValue (nothing moves when numbers change).
import { useRef, useSyncExternalStore } from "react";
import { reactPanel, ActionButton, MonoValue, tr } from "../../ui/src";
import { FEATURES } from "./features";
import { toCsv, type Take } from "./take";
import { addJsonlTake, addSyntheticTake, choreoState, choreoVersion, clearTakes, duration, setCursor, subscribeChoreo, valueAt } from "./store";

const COLORS = ["#2d8cff", "#ff9f43", "#18b87a", "#9b6bff", "#ff5a4d", "#8a93a3"];
const W = 640, ROW = 64;
const useChoreo = () => { useSyncExternalStore(subscribeChoreo, choreoVersion, choreoVersion); return choreoState(); };

function path(take: Take, key: string, lo: number, hi: number, dur: number): string {
  const v = take.traces[key]; let d = ""; let pen = false;
  for (let i = 0; i < v.length; i++) { if (!Number.isFinite(v[i])) { pen = false; continue; } const x = (take.t[i] / dur) * W, y = ROW - 4 - ((v[i] - lo) / (hi - lo || 1)) * (ROW - 8); d += `${pen ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`; pen = true; }
  return d;
}
function ChoreoView() {
  const s = useChoreo(); const file = useRef<HTMLInputElement>(null); const dur = Math.max(duration(), 1e-6);
  const click = (e: React.MouseEvent<SVGSVGElement>) => { const r = e.currentTarget.getBoundingClientRect(); setCursor(((e.clientX - r.left) / r.width) * dur); };
  const keys = (id: string) => s.takes.flatMap((t, ti) => Object.keys(t.traces).filter((k) => k.endsWith("." + id)).map((k) => ({ t, k, ti })));
  const download = () => { const t = s.takes[0]; if (!t) return; const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([toCsv(t)], { type: "text/csv" })); a.download = `${t.name}.csv`; a.click(); URL.revokeObjectURL(a.href); };
  const anySynthetic = s.takes.some((t) => t.origin === "synthetic");
  return <div data-testid="choreo-panel" style={{ display: "flex", flexDirection: "column", gap: "var(--nb-space-1)", height: "100%", minHeight: 0 }}>
    <div style={{ display: "flex", gap: "var(--nb-space-2)", alignItems: "center", minHeight: "var(--nb-ctl-h)" }}>
      <ActionButton testId="choreo-load" title={tr("録画（1 行に 1 コマの JSON）を読み込む", "Load a recording (one JSON frame per line)")} onClick={() => file.current?.click()}>Load…</ActionButton>
      <ActionButton testId="choreo-sample" title={tr("試し用の合成データ（実際の人の動きではありません）", "Synthetic data for trying the screen (not real motion)")} onClick={addSyntheticTake}>Synthetic</ActionButton>
      <ActionButton testId="choreo-csv" title={tr("最初のテイクを CSV で保存", "Save the first take as CSV")} disabled={!s.takes.length} onClick={download}>CSV</ActionButton>
      <ActionButton testId="choreo-clear" disabled={!s.takes.length} onClick={clearTakes}>Clear</ActionButton>
      <input ref={file} type="file" accept=".jsonl,.json,.txt" hidden data-testid="choreo-file" onChange={(e) => { const fl = e.target.files?.[0]; if (fl) void fl.text().then((t) => addJsonlTake(fl.name, t)); e.target.value = ""; }} />
      <span style={{ flex: 1 }} /><span style={{ color: "var(--nb-muted)" }}>t</span><MonoValue chars={7} testId="choreo-time">{s.cursor.toFixed(2)} s</MonoValue>
    </div>
    <div data-testid="choreo-note" role="status" style={{ minHeight: "1.5em", fontSize: "var(--nb-font-1)", color: s.error ? "var(--nb-warn)" : "var(--nb-muted)" }}>
      {s.error || (anySynthetic ? tr("合成データ: 試験用で、実際の人の動きではありません", "Synthetic data: for testing, not real motion") : s.takes.length ? "" : tr("録画を読み込むか、合成データで試せます", "Load a recording, or try the synthetic data"))}
    </div>
    <div data-testid="choreo-legend" style={{ display: "flex", gap: "var(--nb-space-3, 12px)", minHeight: "1.5em", overflow: "hidden", whiteSpace: "nowrap", fontSize: "var(--nb-font-1)" }}>
      {s.takes.map((t, ti) => <span key={t.name} title={t.origin} style={{ overflow: "hidden", textOverflow: "ellipsis" }}><span style={{ color: COLORS[(ti * 2) % COLORS.length] }}>●</span> {t.name} <span style={{ color: "var(--nb-muted)" }}>({t.origin})</span></span>)}
    </div>
    {FEATURES.map((f) => <div key={f.id} data-testid={`choreo-row-${f.id}`} style={{ display: "grid", gridTemplateColumns: "11rem minmax(0,1fr) 11em", gap: "var(--nb-space-2)", alignItems: "stretch", flex: "1 1 0", minHeight: 40 }}>
      <span title={f.basis} style={{ alignSelf: "center", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{tr(f.ja, f.en)} <span style={{ color: "var(--nb-muted)" }}>({f.unit})</span></span>
      {(() => { const ks = keys(f.id); const all = ks.flatMap(({ t, k }) => t.traces[k].filter(Number.isFinite)); const lo = all.length ? Math.min(0, ...all) : 0, hi = all.length ? Math.max(...all) : 1;
        return <svg viewBox={`0 0 ${W} ${ROW}`} preserveAspectRatio="none" width="100%" height="100%" onClick={click} style={{ background: "var(--nb-panel-2, transparent)", border: "1px solid var(--nb-line, #444)", cursor: "crosshair", minHeight: 0 }}>
          {ks.map(({ t, k, ti }, i) => <path key={t.name + k} d={path(t, k, lo, hi, dur)} fill="none" stroke={COLORS[(ti * 2 + i) % COLORS.length]} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />)}
          <line x1={(s.cursor / dur) * W} x2={(s.cursor / dur) * W} y1={0} y2={ROW} stroke="var(--nb-accent, #fff)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
        </svg>; })()}
      <span style={{ alignSelf: "center" }}><MonoValue chars={14} testId={`choreo-val-${f.id}`}>{(() => { const ks = keys(f.id); return ks.length ? ks.map(({ t, k }) => { const v = valueAt(t, k, s.cursor); return Number.isFinite(v) ? v.toFixed(2) : "—"; }).join(" ") : "—"; })()}</MonoValue></span>
    </div>)}
  </div>;
}
export function choreoPanel(o: { id?: string; title?: string } = {}) {
  return reactPanel({ id: o.id ?? "choreo", title: o.title ?? "Choreo", icon: "◐", minSize: { w: 420, h: 380 } }, () => <ChoreoView />);
}
