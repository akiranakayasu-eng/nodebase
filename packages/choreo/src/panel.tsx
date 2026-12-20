// The Choreo panel: features of the loaded takes as stacked traces on one real-seconds axis, a playhead you click to move, and a read-out.
// Fixed layout: every row has a fixed height, the message line is always there, values use MonoValue (nothing moves when numbers change).
import { useRef, useSyncExternalStore } from "react";
import { reactPanel, ActionButton, MonoValue, TextField, tr } from "../../ui/src";
import { FEATURES } from "./features";
import { toCsv, type Take } from "./take";
import { setCamera, setRoom } from "./store";
import { addJsonlTake, addSyntheticTake, choreoState, choreoVersion, clearTakes, duration, setCursor, subscribeChoreo, valueAt } from "./store";

const COLORS = ["#2d8cff", "#ff9f43", "#18b87a", "#9b6bff", "#ff5a4d", "#8a93a3"];
const W = 640, ROW = 64;
const useChoreo = () => { useSyncExternalStore(subscribeChoreo, choreoVersion, choreoVersion); return choreoState(); };

function path(take: Take, key: string, lo: number, hi: number, dur: number): string {
  const v = take.traces[key]; let d = ""; let pen = false;
  for (let i = 0; i < v.length; i++) { if (!Number.isFinite(v[i])) { pen = false; continue; } const x = (take.t[i] / dur) * W, y = ROW - 4 - ((v[i] - lo) / (hi - lo || 1)) * (ROW - 8); d += `${pen ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`; pen = true; }
  return d;
}
/** Both numbers positive -> ok(w, d); otherwise (an empty or wrong box) -> unknown(). */
function num2(a: string, b: string | number, ok: (w: number, d: number) => void, unknown: () => void): void { const w = Number(a), d = Number(b); if (a.trim() && String(b).trim() && w > 0 && d > 0) ok(w, d); else unknown(); }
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
    <div data-testid="choreo-setup" style={{ display: "grid", gridTemplateColumns: "5.5rem repeat(5, minmax(0, 1fr))", gap: "var(--nb-space-1)", alignItems: "center", minHeight: "var(--nb-ctl-h)" }}>
      <span title={tr("部屋の寸法（床の幅 × 奥行、m）。空なら壁の値は出しません", "Room size on the floor (width × depth, m). Empty = no wall values")} style={{ color: "var(--nb-muted)" }}>{tr("部屋 m", "Room m")}</span>
      <TextField mono testId="choreo-room-w" ariaLabel="room width" title={tr("部屋の幅 m", "Room width (m)")} placeholder="W" value={s.room ? String(s.room.x[1] - s.room.x[0]) : ""} onCommit={(v) => num2(v, s.room ? s.room.z[1] - s.room.z[0] : NaN, (w, d) => setRoom({ x: [0, w], z: [0, d], height: s.room?.height ?? 0 }), () => setRoom(undefined))} />
      <TextField mono testId="choreo-room-d" ariaLabel="room depth" title={tr("部屋の奥行 m", "Room depth (m)")} placeholder="D" value={s.room ? String(s.room.z[1] - s.room.z[0]) : ""} onCommit={(v) => num2(s.room ? String(s.room.x[1] - s.room.x[0]) : "", v, (w, d) => setRoom({ x: [0, w], z: [0, d], height: s.room?.height ?? 0 }), () => setRoom(undefined))} />
      <span style={{ gridColumn: "span 3" }} />
      <span title={tr("センサーの位置（m）と向き（°）。深度カメラの録画を読むときに使います", "Sensor position (m) and angles (°), used when a recording is loaded")} style={{ color: "var(--nb-muted)" }}>{tr("カメラ", "Camera")}</span>
      {([["x", 0], ["y", 1], ["z", 2]] as const).map(([n, i]) => <TextField key={n} mono testId={`choreo-cam-${n}`} ariaLabel={`camera ${n}`} title={`${tr("カメラ", "Camera")} ${n} (m)`} placeholder={n} value={String(s.cam.pos[i])} onCommit={(v) => { const x = Number(v); if (Number.isFinite(x)) { const pos = [...s.cam.pos] as [number, number, number]; pos[i] = x; setCamera({ ...s.cam, pos }); } }} />)}
      <TextField mono testId="choreo-cam-yaw" ariaLabel="camera yaw" title={tr("カメラのヨー角（°）", "Camera yaw (°)")} placeholder="yaw°" value={String(Math.round((s.cam.yaw * 180) / Math.PI * 10) / 10)} onCommit={(v) => { const x = Number(v); if (Number.isFinite(x)) setCamera({ ...s.cam, yaw: (x * Math.PI) / 180 }); }} />
      <TextField mono testId="choreo-cam-pitch" ariaLabel="camera pitch" title={tr("カメラのピッチ角（°、＋で下向き）", "Camera pitch (°, + looks down)")} placeholder="pitch°" value={String(Math.round((s.cam.pitch * 180) / Math.PI * 10) / 10)} onCommit={(v) => { const x = Number(v); if (Number.isFinite(x)) setCamera({ ...s.cam, pitch: (x * Math.PI) / 180 }); }} />
    </div>
    <div data-testid="choreo-note" role="status" style={{ minHeight: "1.5em", fontSize: "var(--nb-font-1)", color: s.error ? "var(--nb-warn)" : "var(--nb-muted)" }}>
      {s.error || (anySynthetic ? tr("合成データ: 試験用で、実際の人の動きではありません", "Synthetic data: for testing, not real motion") : s.takes.length ? "" : tr("録画を読み込むか、合成データで試せます", "Load a recording, or try the synthetic data"))}
    </div>
    <div data-testid="choreo-legend" style={{ display: "flex", gap: "var(--nb-space-3, 12px)", minHeight: "1.5em", overflow: "hidden", whiteSpace: "nowrap", fontSize: "var(--nb-font-1)" }}>
      {s.takes.map((t, ti) => <span key={t.name} title={t.origin} style={{ overflow: "hidden", textOverflow: "ellipsis" }}><span style={{ color: COLORS[ti % COLORS.length] }}>●</span> {t.name} <span style={{ color: "var(--nb-muted)" }}>({t.origin})</span></span>)}
    </div>
    {FEATURES.map((f) => <div key={f.id} data-testid={`choreo-row-${f.id}`} style={{ display: "grid", gridTemplateColumns: "11rem minmax(0,1fr) 11em", gap: "var(--nb-space-2)", alignItems: "stretch", flex: "1 1 0", minHeight: 40 }}>
      <span title={f.basis} style={{ alignSelf: "center", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{tr(f.ja, f.en)} <span style={{ color: "var(--nb-muted)" }}>({f.unit})</span></span>
      {(() => { const ks = keys(f.id); const all = ks.flatMap(({ t, k }) => t.traces[k].filter(Number.isFinite)); const lo = all.length ? Math.min(0, ...all) : 0, hi = all.length ? Math.max(...all) : 1;
        return <svg viewBox={`0 0 ${W} ${ROW}`} preserveAspectRatio="none" width="100%" height="100%" onClick={click} style={{ background: "var(--nb-panel-2, transparent)", border: "1px solid var(--nb-line, #444)", cursor: "crosshair", minHeight: 0 }}>
          {ks.map(({ t, k, ti }) => <path key={t.name + k} d={path(t, k, lo, hi, dur)} fill="none" stroke={COLORS[ti % COLORS.length]} strokeDasharray={k.startsWith("p0.") ? undefined : "5 3"} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />)}
          <line x1={(s.cursor / dur) * W} x2={(s.cursor / dur) * W} y1={0} y2={ROW} stroke="var(--nb-accent, #fff)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
        </svg>; })()}
      <span style={{ alignSelf: "center" }}><MonoValue chars={14} testId={`choreo-val-${f.id}`}>{(() => { const ks = keys(f.id); return ks.length ? ks.map(({ t, k }) => { const v = valueAt(t, k, s.cursor); return Number.isFinite(v) ? v.toFixed(2) : "—"; }).join(" ") : "—"; })()}</MonoValue></span>
    </div>)}
  </div>;
}
export function choreoPanel(o: { id?: string; title?: string } = {}) {
  return reactPanel({ id: o.id ?? "choreo", title: o.title ?? "Choreo", icon: "◐", minSize: { w: 420, h: 380 } }, () => <ChoreoView />);
}
