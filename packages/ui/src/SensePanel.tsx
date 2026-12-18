import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { BANDS, cameraVideo, listDevices, senseState, senseVersion, setDevice, setSensitivity, subscribeSense, switchInput } from "./senseInputs";
import { reactPanel } from "./reactPanel";
import { ChoiceButton, MonoValue, StatusButton, TextField } from "./Controls";
import { tr } from "./i18n";

const useSense = () => { useSyncExternalStore(subscribeSense, senseVersion, senseVersion); return senseState(); };
const bar = (v: number): React.CSSProperties => ({ width: `${Math.round(Math.max(0, Math.min(1, v)) * 100)}%`, height: "100%", background: "var(--nb-accent)" });
const track: React.CSSProperties = { height: "var(--nb-space-2)", background: "var(--nb-line)", borderRadius: "var(--nb-radius-sm)", overflow: "hidden" };
const row: React.CSSProperties = { display: "grid", gridTemplateColumns: "5.5rem minmax(4rem,1fr) 4.5em", gap: "var(--nb-space-2)", alignItems: "center", minHeight: "var(--nb-ctl-h)" };

function Section({ kind, title, children }: { kind: "audio" | "camera"; title: string; children: React.ReactNode }) {
  const s = useSense()[kind]; const [devs, setDevs] = useState<{ id: string; label: string }[]>([]);
  useEffect(() => { let dead = false; const load = () => void listDevices(kind).then((d) => { if (!dead) setDevs(d); }); load(); navigator.mediaDevices?.addEventListener?.("devicechange", load); return () => { dead = true; navigator.mediaDevices?.removeEventListener?.("devicechange", load); }; }, [kind, s.on]);
  const opts = [{ value: "", label: tr("既定の機器", "Default device") }, ...devs.map((d) => ({ value: d.id, label: d.label }))];
  return <section data-testid={`sense-${kind}`} style={{ display: "flex", flexDirection: "column", gap: "var(--nb-space-1)" }}>
    <div style={{ display: "flex", alignItems: "center", gap: "var(--nb-space-2)", minHeight: "var(--nb-ctl-h)" }}>
      <strong style={{ flex: "0 0 5.5rem" }}>{title}</strong>
      <StatusButton variant="toggle" on={s.on} testId={`sense-${kind}-on`} labels={["On", "Off"]} title={tr("入力を入れる（ブラウザが許可を聞きます）", "Switch the input on (the browser asks for permission)")} onClick={() => void switchInput(kind, !s.on)}>{s.on ? "On" : "Off"}</StatusButton>
      <div style={{ minWidth: 0, flex: 1, overflow: "hidden" }}><ChoiceButton value={s.deviceId} options={opts} onChange={(v) => setDevice(kind, v)} testId={`sense-${kind}-device`} /></div>
    </div>
    {children}
    <div style={row}><span style={{ color: "var(--nb-muted)" }}>{tr("感度", "Sensitivity")}</span>
      <input type="range" min={0.25} max={4} step={0.05} value={s.sensitivity} aria-label="sensitivity" data-testid={`sense-${kind}-sens`} onChange={(e) => setSensitivity(kind, Number(e.target.value))} style={{ width: "100%", margin: 0, minWidth: 0 }} />
      <TextField mono value={s.sensitivity.toFixed(2)} onCommit={(v) => { const x = Number(v); if (Number.isFinite(x)) setSensitivity(kind, x); }} testId={`sense-${kind}-sens-n`} ariaLabel="sensitivity" /></div>
    <div data-testid={`sense-${kind}-error`} role="status" style={{ minHeight: "1.5em", color: "var(--nb-warn)", fontSize: "var(--nb-font-1)" }}>{s.error}</div>
  </section>;
}

function AudioMeters() {
  const a = useSense().audio;
  return <>
    <div style={row}><span style={{ color: "var(--nb-muted)" }}>{tr("音量", "Level")}</span><div style={track} data-testid="sense-level"><div style={bar(a.level)} /></div><MonoValue chars={5}>{a.level.toFixed(2)}</MonoValue></div>
    <div style={row}><span style={{ color: "var(--nb-muted)" }}>{tr("帯域", "Bands")}</span>
      <div data-testid="sense-bands" style={{ display: "grid", gridTemplateColumns: `repeat(${BANDS}, 1fr)`, gap: "var(--nb-space-1)", height: "2.5rem", alignItems: "end" }}>{a.bands.map((v, i) => <div key={i} style={{ height: "100%", background: "var(--nb-line)", borderRadius: "var(--nb-radius-sm)", display: "flex", alignItems: "flex-end", overflow: "hidden" }}><div style={{ width: "100%", height: `${Math.round(v * 100)}%`, background: "var(--nb-accent)" }} /></div>)}</div><span /></div>
    <div style={row}><span style={{ color: "var(--nb-muted)" }}>{tr("拍", "Beat")}</span>
      <div style={{ display: "flex", alignItems: "center", gap: "var(--nb-space-2)" }}><span data-testid="sense-beat" data-on={a.beat ? "1" : "0"} style={{ width: "0.75rem", height: "0.75rem", borderRadius: "50%", border: "var(--nb-border-w) solid var(--nb-accent)", background: a.beat ? "var(--nb-accent)" : "transparent", flex: "0 0 auto" }} /><span style={{ color: "var(--nb-muted)" }}>BPM</span></div><MonoValue chars={5} testId="sense-bpm">{a.bpm ? Math.round(a.bpm) : "–"}</MonoValue></div>
  </>;
}

function CameraView() {
  const c = useSense().camera; const cv = useRef<HTMLCanvasElement>(null);
  useEffect(() => { const t = setInterval(() => { const v = cameraVideo(), g = cv.current?.getContext("2d"); if (!cv.current || !g) return; if (v && v.videoWidth) g.drawImage(v, 0, 0, cv.current.width, cv.current.height); else g.clearRect(0, 0, cv.current.width, cv.current.height); }, 100); return () => clearInterval(t); }, []);
  return <>
    <div style={{ display: "flex", justifyContent: "center" }}>
      <div data-testid="sense-preview" style={{ position: "relative", width: "13.333rem", height: "10rem", background: "var(--nb-bg)", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: "var(--nb-radius)", overflow: "hidden" }}>
        <canvas ref={cv} width={160} height={120} style={{ width: "100%", height: "100%", display: "block", transform: "scaleX(-1)" }} />
        <span aria-hidden data-testid="sense-motion-marker" style={{ position: "absolute", left: `${(1 - c.x) * 100}%`, top: `${c.y * 100}%`, width: "0.75rem", height: "0.75rem", marginLeft: "-0.375rem", marginTop: "-0.375rem", borderRadius: "50%", border: "var(--nb-border-w) solid var(--nb-accent)", opacity: c.amount > 0.01 ? 1 : 0 }} />
      </div></div>
    <div style={row}><span style={{ color: "var(--nb-muted)" }}>{tr("動き", "Motion")}</span><div style={track} data-testid="sense-motion"><div style={bar(c.amount)} /></div><MonoValue chars={5}>{c.amount.toFixed(2)}</MonoValue></div>
  </>;
}

/**
 * The shared Inputs panel: switch the microphone and the camera on, pick the device, watch the level, bands, beat and motion, set the sensitivity.
 * What the values drive is the app's (nodes read them; the app's plugin decides). Fixed layout: meters have a fixed size, the preview has a fixed size, the message line is always there.
 */
export function sensePanel(o: { id?: string; title?: string } = {}) {
  return reactPanel({ id: o.id ?? "sense", title: o.title ?? "Inputs", icon: "◉", minSize: { w: 300, h: 320 } }, () => <div style={{ display: "flex", flexDirection: "column", gap: "var(--nb-space-3)" }}>
    <Section kind="audio" title={tr("音", "Audio")}><AudioMeters /></Section>
    <Section kind="camera" title={tr("カメラ", "Camera")}><CameraView /></Section>
  </div>);
}
