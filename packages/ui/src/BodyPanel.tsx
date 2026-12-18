import { useRef, useState, useSyncExternalStore } from "react";
import { bodyState, bodyVersion, connectBody, playBodyRecording, stopBody, subscribeBody } from "./senseBody";
import { reactPanel } from "./reactPanel";
import { MonoValue, StatusButton, TextField } from "./Controls";
import { tr } from "./i18n";

const useBody = () => { useSyncExternalStore(subscribeBody, bodyVersion, bodyVersion); return bodyState(); };
const row: React.CSSProperties = { display: "grid", gridTemplateColumns: "5.5rem minmax(4rem,1fr) 6em", gap: "var(--nb-space-2)", alignItems: "center", minHeight: "var(--nb-ctl-h)" };
const dim: React.CSSProperties = { color: "var(--nb-muted)" };

/**
 * The shared Body input panel (depth / skeleton): an address for the stream (ws://host:port) with Connect, or a recording file to play back,
 * and readouts of what the nodes get. Fixed layout: every row has a fixed size, the message line is always there.
 */
function BodyView({ defaultUrl }: { defaultUrl?: string }) {
    const s = useBody(); const f = s.frame; const [url, setUrl] = useState(s.url || defaultUrl || ""); const file = useRef<HTMLInputElement>(null);
    const on = s.source !== "off";
    return <div data-testid="body-panel" style={{ display: "flex", flexDirection: "column", gap: "var(--nb-space-1)" }}>
      <div style={row}><span style={dim}>{tr("接続先", "Stream")}</span><TextField mono value={url} onCommit={setUrl} testId="body-url" ariaLabel="stream address" placeholder="ws://host:9101" />
        <StatusButton variant="toggle" on={s.source === "socket"} testId="body-connect" labels={["Connected", "Connect"]} title={tr("つなぐ・切る", "Connect / disconnect")} onClick={() => { if (s.source === "socket") stopBody(); else if (url) connectBody(url); }}>{s.source === "socket" ? "Connected" : "Connect"}</StatusButton></div>
      <div style={row}><span style={dim}>{tr("録画", "Recording")}</span><span style={{ ...dim, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} data-testid="body-source">{s.source === "recording" ? `${s.recording} ${tr("コマ（くり返し）", "frames (looping)")}` : tr("センサーが無いときの試験用", "For use without the sensor")}</span>
        <StatusButton testId="body-load" title={tr("録画（1 行に 1 コマの JSON）を再生", "Play a recording (one JSON frame per line)")} onClick={() => file.current?.click()}>Load…</StatusButton>
        <input ref={file} type="file" accept=".jsonl,.json,.txt" hidden data-testid="body-file" onChange={(e) => { const fl = e.target.files?.[0]; if (fl) void fl.text().then((t) => playBodyRecording(t)); e.target.value = ""; }} /></div>
      <div style={row}><span style={dim}>{tr("人", "People")}</span><span data-testid="body-present" data-on={f.present ? "1" : "0"}>{f.present ? tr("いる", "Present") : tr("いない", "None")}</span><MonoValue chars={6}>{String(f.count)}</MonoValue></div>
      <div style={row}><span style={dim}>{tr("速さ", "Speed")}</span><span style={dim}>m/s</span><MonoValue chars={6}>{f.speed.toFixed(2)}</MonoValue></div>
      <div style={row}><span style={dim}>{tr("前景", "Foreground")}</span><span style={dim}>0..1</span><MonoValue chars={6}>{f.foreground.toFixed(2)}</MonoValue></div>
      <div style={row}><span style={dim}>{tr("中心", "Centre")}</span><span style={dim}>x y z (m)</span><MonoValue chars={18}>{f.center.map((v) => v.toFixed(2)).join(" ")}</MonoValue></div>
      <div style={row}><span style={dim}>{tr("コマ数", "Frames")}</span><span style={dim}>{on ? tr("受信中", "running") : tr("止まっています", "stopped")}</span><MonoValue chars={6}>{String(s.frames)}</MonoValue></div>
      <div data-testid="body-error" role="status" style={{ minHeight: "1.5em", color: "var(--nb-warn)", fontSize: "var(--nb-font-1)" }}>{s.error}</div>
    </div>;
}
export function bodyPanel(o: { id?: string; title?: string; defaultUrl?: string } = {}) {
  return reactPanel({ id: o.id ?? "body", title: o.title ?? "Body input", icon: "☍", minSize: { w: 300, h: 260 } }, () => <BodyView defaultUrl={o.defaultUrl} />);
}
