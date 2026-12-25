import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { BANDS, cameraVideo, listDevices, loadSong, pauseSong, playSong, seekSong, senseState, senseVersion, setAudioSource, setDevice, setGainMode, setSensitivity, stopSong, subscribeSense, switchInput } from "./senseInputs";
import { reactPanel } from "./reactPanel";
import { ChoiceButton, IconButton, MonoValue, StatusButton, TextField } from "./Controls";
import { tr } from "./i18n";
import { ResizableFrame } from "./ResizableFrame";
import { SubTabs, type SubTab } from "./SubTabs";
import { cameraMapper, cameraOverlays, cameraOverlayVersion, cameraView, overlayState, setCameraView, setOverlayOn, setOverlayOpacity, subscribeCameraOverlay } from "./cameraOverlay";
import { handCameraVersion, handCameraVideo, restartHandCamera, setHandDevice, subscribeHandCamera } from "./senseHand";
import { cameraQuality, setCameraQuality, type CameraQuality } from "./cameraStream";

const useSense = () => { useSyncExternalStore(subscribeSense, senseVersion, senseVersion); return senseState(); };
const bar = (v: number): React.CSSProperties => ({ width: `${Math.round(Math.max(0, Math.min(1, v)) * 100)}%`, height: "100%", background: "var(--nb-accent)" });
const track: React.CSSProperties = { height: "var(--nb-space-2)", background: "var(--nb-line)", borderRadius: "var(--nb-radius-sm)", overflow: "hidden" };
const row: React.CSSProperties = { display: "grid", gridTemplateColumns: "5.5rem minmax(4rem,1fr) 4.5em", gap: "var(--nb-space-2)", alignItems: "center", minHeight: "var(--nb-ctl-h)" };

/** Gain mode of the audio: Auto / Manual, and the gain in effect now. The Sensitivity row below is the manual value (dimmed in Auto). Fixed size, so nothing moves when it changes. */
function GainRow() {
  const a = useSense().audio, auto = a.gainMode === "auto";
  return <div style={row}><span style={{ color: "var(--nb-muted)" }}>{tr("音量の調整", "Gain")}</span>
    <StatusButton variant="toggle" on={auto} testId="sense-audio-gain-mode" labels={["Auto", "Manual"]} title={auto ? tr("自動: 曲は全体で、マイクは 10〜20 秒かけてゆっくり合わせる。押すと手動（下の感度）", "Auto: a song is levelled over its whole length, the microphone follows slowly (10-20 s). Press for Manual (the Sensitivity below)") : tr("手動: 下の感度の値で固定。押すと自動", "Manual: the Sensitivity below, fixed. Press for Auto")} onClick={() => setGainMode(auto ? "manual" : "auto")}>{auto ? "Auto" : "Manual"}</StatusButton>
    <MonoValue chars={7} testId="sense-audio-gain">{`×${a.gain.toFixed(2)}`}</MonoValue></div>;
}
const mmss = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
/** Seek bar of the song: Stop, the bar (click or drag to move; the tempo and beats follow at once) and "now / total". Always drawn (disabled for the microphone) so the section never changes height. */
function SeekRow() {
  const s = useSense().audio, d = s.song.duration, on = s.source === "song" && !!s.song.name && !s.song.loading; const [drag, setDrag] = useState<number | null>(null); const pos = drag ?? s.song.position;
  const commit = () => { if (drag !== null) { seekSong(drag); setDrag(null); } };
  return <div style={{ display: "flex", alignItems: "center", gap: "var(--nb-space-2)", minHeight: "var(--nb-ctl-h)" }}>
    <IconButton testId="sense-audio-stop" icon="⏹" disabled={!on || (!s.song.playing && !s.song.paused && s.song.position === 0)} onClick={() => stopSong()} label={tr("止めて頭に戻す", "Stop and return to the start")} />
    <input type="range" min={0} max={Math.max(0.01, d)} step={0.01} value={Math.min(pos, Math.max(0.01, d))} disabled={!on} aria-label="position" data-testid="sense-audio-seek"
      onChange={(e) => setDrag(Number(e.target.value))} onPointerUp={commit} onKeyUp={commit} onBlur={commit} style={{ flex: 1, minWidth: 0, margin: 0 }} />
    <MonoValue chars={13} testId="sense-audio-time">{`${mmss(pos)} / ${mmss(d)}`}</MonoValue>
  </div>;
}
/** The two top rows of the Audio section: row 1 = title, On/Play toggle, source (Microphone / Song file); row 2 = the device (microphone) or Load + the song's name, length and tempo (song). Same height either way, so switching the source moves nothing. */
function AudioHead() {
  const s = useSense().audio; const [devs, setDevs] = useState<{ id: string; label: string }[]>([]); const file = useRef<HTMLInputElement>(null); const song = s.source === "song";
  useEffect(() => { let dead = false; const load = () => void listDevices("audio").then((d) => { if (!dead) setDevs(d); }); load(); navigator.mediaDevices?.addEventListener?.("devicechange", load); return () => { dead = true; navigator.mediaDevices?.removeEventListener?.("devicechange", load); }; }, [s.on]);
  const opts = [{ value: "", label: tr("既定の機器", "Default device") }, ...devs.map((d) => ({ value: d.id, label: d.label }))];
  const running = song ? s.song.playing : s.on, ready = !song || (!!s.song.name && !s.song.loading);
  const info = s.song.loading ? tr("解析中…", "Analysing…") : s.song.name ? `${s.song.name} · ${s.song.bpm ? `${s.song.bpm} bpm` : tr("拍が不明", "no clear beat")}` : tr("曲が読み込まれていません。ファイルはこの端末から出ません。", "No song loaded. The file stays on this device.");
  return <>
    <div style={{ display: "flex", alignItems: "center", gap: "var(--nb-space-2)", minHeight: "var(--nb-ctl-h)" }}>
      <strong style={{ flex: "0 0 5.5rem" }}>{tr("音", "Audio")}</strong>
      <IconButton pressed={running} disabled={!ready} testId="sense-audio-on" icon={song ? (running ? "⏸" : "▶") : "🎤"} label={song ? (running ? tr("曲を一時停止（再生中）", "Pause the song (playing)") : tr("曲を再生（一時停止中。止めた位置から続く）", "Play the song (paused; continues from where it stopped)")) : (running ? tr("マイクを切る（入力中）", "Switch the microphone off (listening)") : tr("マイクを入れる（切れています。ブラウザが許可を聞きます）", "Switch the microphone on (off; the browser asks for permission)"))}
        onClick={() => { if (song) { if (s.song.playing) pauseSong(); else playSong(); } else void switchInput("audio", !s.on); }} />
      <div style={{ minWidth: 0, flex: 1, overflow: "hidden" }}><ChoiceButton value={s.source} options={[{ value: "mic" as const, label: tr("マイク", "Microphone") }, { value: "song" as const, label: tr("曲ファイル", "Song file") }]} onChange={(v) => setAudioSource(v)} testId="sense-audio-source" /></div>
    </div>
    <div style={{ display: "flex", alignItems: "center", gap: "var(--nb-space-2)", minHeight: "var(--nb-ctl-h)" }}>
      {song ? <>
        <input ref={file} type="file" accept="audio/*" data-testid="sense-audio-file" style={{ display: "none" }} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void f.arrayBuffer().then((b) => loadSong(f.name, b)); }} />
        <IconButton testId="sense-audio-load" icon="📂" disabled={s.song.loading} onClick={() => file.current?.click()} label={tr("音楽ファイルを読み込む（ファイルはこの端末から出ません）", "Load an audio file (it stays on this device)")} />
        <span data-testid="sense-audio-song" style={{ minWidth: 0, flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "var(--nb-muted)" }}>{info}</span></>
        : <div style={{ minWidth: 0, flex: 1, overflow: "hidden" }}><ChoiceButton value={s.deviceId} options={opts} onChange={(v) => setDevice("audio", v)} testId="sense-audio-device" /></div>}
    </div>
    <SeekRow />
  </>;
}

function Section({ kind, title, children }: { kind: "audio" | "camera"; title: string; children: React.ReactNode }) {
  const s = useSense()[kind]; const [devs, setDevs] = useState<{ id: string; label: string }[]>([]);
  useEffect(() => { let dead = false; const load = () => void listDevices(kind).then((d) => { if (!dead) setDevs(d); }); load(); navigator.mediaDevices?.addEventListener?.("devicechange", load); return () => { dead = true; navigator.mediaDevices?.removeEventListener?.("devicechange", load); }; }, [kind, s.on]);
  const opts = [{ value: "", label: tr("既定の機器", "Default device") }, ...devs.map((d) => ({ value: d.id, label: d.label }))];
  return <section data-testid={`sense-${kind}`} style={{ display: "flex", flexDirection: "column", gap: "var(--nb-space-1)" }}>
    {kind === "audio" ? <AudioHead /> : <div style={{ display: "flex", alignItems: "center", gap: "var(--nb-space-2)", minHeight: "var(--nb-ctl-h)" }}>
      <strong style={{ flex: "0 0 5.5rem" }}>{title}</strong>
      <IconButton pressed={s.on} testId={`sense-${kind}-on`} icon="📷" label={s.on ? tr("カメラを止める（動作中）", "Stop the camera (running)") : tr("カメラを始める（停止中。ブラウザが許可を聞きます）", "Start the camera (stopped; the browser asks for permission)")} onClick={() => void switchInput(kind, !s.on)} />
      <div style={{ minWidth: 0, flex: 1, overflow: "hidden" }}><ChoiceButton value={s.deviceId} options={opts} onChange={(v) => setDevice(kind, v)} testId={`sense-${kind}-device`} /></div>
    </div>}
    {children}
    {kind === "audio" && <GainRow />}
    <div style={row}><span style={{ color: "var(--nb-muted)" }}>{tr("感度", "Sensitivity")}</span>
      <input type="range" min={0.25} max={4} step={0.05} value={s.sensitivity} disabled={kind === "audio" && (s as { gainMode?: string }).gainMode === "auto"} aria-label="sensitivity" data-testid={`sense-${kind}-sens`} onChange={(e) => setSensitivity(kind, Number(e.target.value))} style={{ width: "100%", margin: 0, minWidth: 0 }} />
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
    <div style={row}><span style={{ color: "var(--nb-muted)" }}>{tr("低音", "Bass")}</span><div style={track} data-testid="sense-bass"><div style={bar(a.bass)} /></div><MonoValue chars={5}>{a.bass.toFixed(2)}</MonoValue></div>
    <div style={row}><span style={{ color: "var(--nb-muted)" }}>{tr("盛り上がり", "Build-up")}</span><div style={track} data-testid="sense-intensity"><div style={bar(a.intensity)} /></div><MonoValue chars={5}>{a.intensity.toFixed(2)}</MonoValue></div>
    <div style={row}><span style={{ color: "var(--nb-muted)" }}>{tr("拍", "Beat")}</span>
      <div style={{ display: "flex", alignItems: "center", gap: "var(--nb-space-2)" }}><span data-testid="sense-beat" data-on={a.beat ? "1" : "0"} style={{ width: "0.75rem", height: "0.75rem", borderRadius: "50%", border: "var(--nb-border-w) solid var(--nb-accent)", background: a.beat ? "var(--nb-accent)" : "transparent", flex: "0 0 auto" }} /><span style={{ color: "var(--nb-muted)" }}>BPM</span></div><MonoValue chars={5} testId="sense-bpm">{a.bpm ? Math.round(a.bpm) : "–"}</MonoValue></div>
  </>;
}

function CameraView() {
  const c = useSense().camera; const cv = useRef<HTMLCanvasElement>(null);
  useEffect(() => { const t = setInterval(() => { const v = cameraVideo(), g = cv.current?.getContext("2d"); if (!cv.current || !g) return; if (v && v.videoWidth) g.drawImage(v, 0, 0, cv.current.width, cv.current.height); else g.clearRect(0, 0, cv.current.width, cv.current.height); }, 100); return () => clearInterval(t); }, []);
  return <>
    <ResizableFrame id="camera" testId="sense-preview">
      <canvas ref={cv} width={160} height={120} style={{ width: "100%", height: "100%", display: "block", transform: "scaleX(-1)" }} />
      <span aria-hidden data-testid="sense-motion-marker" style={{ position: "absolute", left: `${(1 - c.x) * 100}%`, top: `${c.y * 100}%`, width: "0.75rem", height: "0.75rem", marginLeft: "-0.375rem", marginTop: "-0.375rem", borderRadius: "50%", border: "var(--nb-border-w) solid var(--nb-accent)", opacity: c.amount > 0.01 ? 1 : 0 }} />
    </ResizableFrame>
    <div style={row}><span style={{ color: "var(--nb-muted)" }}>{tr("動き", "Motion")}</span><div style={track} data-testid="sense-motion"><div style={bar(c.amount)} /></div><MonoValue chars={5}>{c.amount.toFixed(2)}</MonoValue></div>
  </>;
}

/** A section a plugin adds to the Inputs panel (after the built-in Audio and Camera): a title and a fixed-layout view of whatever the app watches. The base knows nothing about the content. */
export interface InputSectionDef {
  id: string; ja: string; en: string;
  /** Position after the built-in sections; lower first (default 100). */
  order?: number;
  /** The content. Keep the layout fixed (meters of fixed size, MonoValue for numbers, FieldRow for label + value). Re-rendered when the app tells it to (it may use its own subscriptions). */
  render(): React.ReactNode;
  /** Return false to hide the section for now (default: shown). */
  visible?(): boolean;
  /** Tabs look only: the small state dot on this section's tab. "off" (hollow), "on" (the source is live), "active" (it is reacting now). Default: no dot. */
  status?(): "off" | "on" | "active";
}
const inputSections = new Map<string, InputSectionDef>(); let sectionsVer = 0; const sectionSubs = new Set<() => void>();
/** Add (or replace) a section of the Inputs panel. Returns a function that removes it. */
export function registerInputSection(def: InputSectionDef): () => void { inputSections.set(def.id, def); sectionsVer++; sectionSubs.forEach((f) => f()); return () => { if (inputSections.get(def.id) === def) { inputSections.delete(def.id); sectionsVer++; sectionSubs.forEach((f) => f()); } }; }
/** Tell the Inputs panel that a section's `visible()` or content source changed, so it draws again now (otherwise it draws again when an input value changes). */
export function notifyInputSections(): void { sectionsVer++; sectionSubs.forEach((f) => f()); }
const useSections = () => { useSyncExternalStore((f) => { sectionSubs.add(f); return () => { sectionSubs.delete(f); }; }, () => sectionsVer, () => sectionsVer); return [...inputSections.values()].filter((d) => d.visible?.() !== false).sort((a, b) => (a.order ?? 100) - (b.order ?? 100)); };
function ExtraSections() {
  const list = useSections();
  return <>{list.map((d) => <section key={d.id} data-testid={`sense-section-${d.id}`} style={{ display: "flex", flexDirection: "column", gap: "var(--nb-space-1)" }}>
    <div style={{ display: "flex", alignItems: "center", minHeight: "var(--nb-ctl-h)" }}><strong>{tr(d.ja, d.en)}</strong></div>{d.render()}</section>)}</>;
}

/** One analysis of the shared camera (Motion, Hand, …): a row with an On/Off icon button and a state line, an optional detail under the row while it is on, and an optional drawing over the shared picture. The base knows nothing about the content. */
export interface CameraAnalysisDef {
  id: string; ja: string; en: string;
  /** test id of the On/Off button (default `cam-analysis-<id>-on`) */ onTestId?: string;
  /** Position among the analyses; lower first (default 100; the built-in Motion is 0). */
  order?: number;
  /** Is it running now (or starting)? */
  on(): boolean;
  /** Switch it on or off (a person pressed the row's button). The camera itself is shared: it opens once and closes when the last analysis lets go. */
  setOn(on: boolean): void;
  /** The one-line state shown beside the button (fixed height; keep it short). */
  status?(): string;
  /** Detail shown under the row while it is on (fixed layout). */
  render?(): React.ReactNode;
  /** Drawn over the shared picture (absolutely positioned, pointer-events none). */
  overlay?(): React.ReactNode;
  /** Tabs look only: the state dot on the Camera tab counts "active" while any analysis reports it. */
  active?(): boolean;
}
const cameraAnalyses = new Map<string, CameraAnalysisDef>(); let camVer = 0; const camSubs = new Set<() => void>();
const camEmit = () => { camVer++; camSubs.forEach((f) => f()); };
/** Add (or replace) an analysis row of the Camera tab. Returns a function that removes it. */
export function registerCameraAnalysis(def: CameraAnalysisDef): () => void { cameraAnalyses.set(def.id, def); camEmit(); return () => { if (cameraAnalyses.get(def.id) === def) { cameraAnalyses.delete(def.id); camEmit(); } }; }
/** Tell the Camera tab that an analysis changed (on/off, state text), so it draws again now. */
export function notifyCameraAnalyses(): void { camEmit(); }
const camList = (): CameraAnalysisDef[] => [...cameraAnalyses.values()];
const useCamAnalyses = (): CameraAnalysisDef[] => { useSyncExternalStore((f) => { camSubs.add(f); return () => { camSubs.delete(f); }; }, () => camVer, () => camVer); return [...cameraAnalyses.values()].sort((a, b) => (a.order ?? 100) - (b.order ?? 100)); };

/** Make a picture canvas as sharp as it is shown: its pixel size follows its shown size times the screen's pixel ratio (4:3, 160..1280 wide). */
function fitCanvas(c: HTMLCanvasElement): void { const w = Math.min(1280, Math.max(160, Math.round(c.clientWidth * (window.devicePixelRatio || 1)))), h = Math.round((w * 3) / 4); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } }
/** The overlay layer over the picture: every registered layer that is On, in order, drawn about 20 times a second through the picture's mapping (mirror, turn, fit) and its own opacity. */
function OverlayLayer() {
  const cv = useRef<HTMLCanvasElement>(null);
  useEffect(() => { const t = setInterval(() => { const c = cv.current, g = c?.getContext("2d"); if (!c || !g) return; fitCanvas(c); g.clearRect(0, 0, c.width, c.height);
    const v = (cameraVideo() ?? handCameraVideo()) as HTMLVideoElement | null, m = cameraMapper(c.width, c.height, v?.videoWidth || 4, v?.videoHeight || 3);
    for (const l of cameraOverlays()) { const o = overlayState(l.id); if (!o.on) continue; g.save(); g.globalAlpha = o.opacity; try { l.draw(g, m); } catch { /* one layer's error must not stop the others */ } g.restore(); } }, 33); return () => clearInterval(t); }, []);
  return <canvas ref={cv} width={320} height={240} data-testid="cam-overlay-layer" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none", color: "var(--nb-accent)" }} />;
}

/** The Camera tab: one camera (device choice + picture), then one row per analysis with its own On/Off. Nothing moves when an analysis is switched. */
function CameraTab() {
  useSyncExternalStore(subscribeHandCamera, handCameraVersion, handCameraVersion); useSyncExternalStore(subscribeCameraOverlay, cameraOverlayVersion, cameraOverlayVersion); const st = useSense(); const list = useCamAnalyses(); const view = cameraView(), layers = cameraOverlays(); const [devs, setDevs] = useState<{ id: string; label: string }[]>([]);
  useEffect(() => { let dead = false; const load = () => void listDevices("camera").then((d) => { if (!dead) setDevs(d); }); load(); navigator.mediaDevices?.addEventListener?.("devicechange", load); return () => { dead = true; navigator.mediaDevices?.removeEventListener?.("devicechange", load); }; }, [st.camera.on]);
  const opts = [{ value: "", label: tr("既定の機器", "Default device") }, ...devs.map((d) => ({ value: d.id, label: d.label }))];
  const cv = useRef<HTMLCanvasElement>(null);
  useEffect(() => { const t = setInterval(() => { const v = (cameraVideo() ?? handCameraVideo()) as HTMLVideoElement | null, cnv = cv.current, g = cnv?.getContext("2d"); if (!cnv || !g) return; fitCanvas(cnv); g.clearRect(0, 0, cnv.width, cnv.height);
    if (v && v.videoWidth) { const m = cameraMapper(cnv.width, cnv.height, v.videoWidth, v.videoHeight); g.save(); m.apply(g); g.drawImage(v, -v.videoWidth / 2, -v.videoHeight / 2, v.videoWidth, v.videoHeight); g.restore(); } }, 33); return () => clearInterval(t); }, []);
  const c = st.camera;
  const [qBusy, setQBusy] = useState(false);
  /** Change the camera quality: every reader lets go of the device, then they open it again at the new size (a reader left on the old base would keep the old picture). */
  const changeQuality = async (q: CameraQuality) => { if (qBusy || q === cameraQuality()) return; setQBusy(true); const motionWas = c.on; try { if (motionWas) await switchInput("camera", false); setCameraQuality(q); await restartHandCamera(); if (motionWas) await switchInput("camera", true); } finally { setQBusy(false); } };
  const qOpts = [{ value: "low", label: tr("低（320×240・15コマ）", "Low (320×240, 15 fps)") }, { value: "standard", label: tr("標準（640×480・30コマ）", "Standard (640×480, 30 fps)") }, { value: "high", label: tr("高（1280×720・30コマ・GPU）", "High (1280×720, 30 fps, GPU)") }];
  const motion: CameraAnalysisDef = { id: "motion", onTestId: "sense-camera-on", ja: "動き", en: "Motion", order: 0, on: () => c.on, setOn: (on) => void switchInput("camera", on), status: () => (c.on ? tr(`量 ${c.amount.toFixed(2)}`, `amount ${c.amount.toFixed(2)}`) : tr("切れています", "off")),
    render: () => <><div style={row}><span style={{ color: "var(--nb-muted)" }}>{tr("動き", "Motion")}</span><div style={track} data-testid="sense-motion"><div style={bar(c.amount)} /></div><MonoValue chars={5}>{c.amount.toFixed(2)}</MonoValue></div>
      <div style={row}><span style={{ color: "var(--nb-muted)" }}>{tr("感度", "Sensitivity")}</span><input type="range" min={0.25} max={4} step={0.05} value={c.sensitivity} aria-label="sensitivity" data-testid="sense-camera-sens" onChange={(e) => setSensitivity("camera", Number(e.target.value))} style={{ width: "100%", margin: 0, minWidth: 0 }} /><TextField mono value={c.sensitivity.toFixed(2)} onCommit={(v) => { const x = Number(v); if (Number.isFinite(x)) setSensitivity("camera", x); }} testId="sense-camera-sens-n" ariaLabel="sensitivity" /></div></>,
    overlay: () => { const pv = (cameraVideo() ?? handCameraVideo()) as HTMLVideoElement | null, mp = cameraMapper(100, 75, pv?.videoWidth || 4, pv?.videoHeight || 3, view).pt(c.x, c.y); return <span aria-hidden data-testid="sense-motion-marker" style={{ position: "absolute", left: `${mp[0]}%`, top: `${mp[1] / 0.75}%`, width: "0.75rem", height: "0.75rem", marginLeft: "-0.375rem", marginTop: "-0.375rem", borderRadius: "50%", border: "var(--nb-border-w) solid var(--nb-accent)", opacity: c.amount > 0.01 ? 1 : 0 }} />; }, active: () => c.amount > 0.02 };
  const all = [motion, ...list];
  return <section data-testid="sense-camera" style={{ display: "flex", flexDirection: "column", gap: "var(--nb-space-1)" }}>
    <div style={{ display: "flex", alignItems: "center", gap: "var(--nb-space-2)", minHeight: "var(--nb-ctl-h)" }}>
      <strong style={{ flex: "0 0 5.5rem" }}>{tr("カメラ", "Camera")}</strong>
      <div style={{ minWidth: 0, flex: 1, overflow: "hidden" }}><ChoiceButton value={c.deviceId} options={opts} onChange={(v) => { setDevice("camera", v); setHandDevice(v); }} testId="sense-camera-device" /></div>
      <IconButton pressed={view.mirror} testId="cam-view-mirror" icon="⇋" label={view.mirror ? tr("鏡のように表示（オン）", "Shown as in a mirror (on)") : tr("鏡のように表示（オフ）", "Shown as in a mirror (off)")} onClick={() => setCameraView({ mirror: !view.mirror })} />
      <IconButton pressed={view.rotate !== 0} testId="cam-view-rotate" icon="↻" label={tr(`映像を右に 90° 回す（今 ${view.rotate}°）`, `Turn the picture 90° clockwise (now ${view.rotate}°)`)} onClick={() => setCameraView({ rotate: ((view.rotate + 90) % 360) as 0 | 90 | 180 | 270 })} />
    </div>
    <div style={{ display: "flex", alignItems: "center", gap: "var(--nb-space-2)", minHeight: "var(--nb-ctl-h)" }}>
      <strong style={{ flex: "0 0 5.5rem" }}>{tr("画質", "Quality")}</strong>
      <div style={{ minWidth: 0, flex: 1, overflow: "hidden" }}><ChoiceButton value={cameraQuality()} options={qOpts} onChange={(v) => void changeQuality(v as CameraQuality)} testId="sense-camera-quality" /></div>
    </div>
    <ResizableFrame id="camera" testId="sense-preview">
      <canvas ref={cv} width={640} height={480} style={{ width: "100%", height: "100%", display: "block" }} />
      <OverlayLayer />
      {all.map((a) => <span key={a.id}>{a.on() ? a.overlay?.() : null}</span>)}
    </ResizableFrame>
    {layers.map((l) => { const o = overlayState(l.id); return <div key={l.id} data-testid={`cam-overlay-${l.id}`} style={{ display: "flex", alignItems: "center", gap: "var(--nb-space-2)", minHeight: "var(--nb-ctl-h)" }}>
      <strong style={{ flex: "0 0 5.5rem", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{tr(l.ja, l.en)}</strong>
      <IconButton pressed={o.on} testId={`cam-overlay-${l.id}-on`} icon="◫" label={o.on ? tr(`${l.ja}の重ね表示を消す（表示中）`, `Hide the ${l.en} overlay (shown)`) : tr(`${l.ja}を映像に重ねる（非表示）`, `Show the ${l.en} overlay (hidden)`)} onClick={() => setOverlayOn(l.id, !o.on)} />
      <input type="range" min={0} max={1} step={0.05} value={o.opacity} aria-label={`${l.en} opacity`} data-testid={`cam-overlay-${l.id}-opacity`} onChange={(e) => setOverlayOpacity(l.id, Number(e.target.value))} style={{ width: "100%", margin: 0, minWidth: 0 }} />
    </div>; })}
    {all.map((a) => <div key={a.id} data-testid={`cam-analysis-${a.id}`} style={{ display: "flex", flexDirection: "column", gap: "var(--nb-space-1)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: "var(--nb-space-2)", minHeight: "var(--nb-ctl-h)" }}>
        <strong style={{ flex: "0 0 5.5rem" }}>{tr(a.ja, a.en)}</strong>
        <IconButton pressed={a.on()} testId={a.onTestId ?? `cam-analysis-${a.id}-on`} icon="⏻" label={a.on() ? tr(`${a.ja}を止める（動作中）`, `Switch ${a.en} off (running)`) : tr(`${a.ja}を始める（停止中）`, `Switch ${a.en} on (off)`)} onClick={() => a.setOn(!a.on())} />
        <span data-testid={`cam-analysis-${a.id}-status`} style={{ minWidth: 0, flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "var(--nb-muted)", fontVariantNumeric: "tabular-nums" }}>{a.status?.() ?? ""}</span>
      </div>
      {a.on() ? a.render?.() : null}
    </div>)}
    <div data-testid="sense-camera-error" role="status" style={{ minHeight: "1.5em", color: "var(--nb-warn)", fontSize: "var(--nb-font-1)" }}>{c.error}</div>
  </section>;
}

/**
 * The shared Inputs panel: switch the microphone and the camera on, pick the device, watch the level, bands, beat and motion, set the sensitivity.
 * Plugins add their own sections with registerInputSection (one Inputs panel for everything the app watches). What the values drive is the app's (nodes read them; the app's plugin decides). Fixed layout: meters have a fixed size, the preview has a fixed size, the message line is always there.
 */
export function sensePanel(o: { id?: string; title?: string; /** Show Audio / Camera / the registered sections as sub-tabs (one at a time, each tab with a state dot) instead of one long column. */ tabs?: boolean } = {}) {
  return reactPanel({ id: o.id ?? "sense", title: o.title ?? "Inputs", icon: "◉", minSize: { w: 300, h: 320 } }, () => o.tabs ? <InputTabs /> : <div style={{ display: "flex", flexDirection: "column", gap: "var(--nb-space-3)" }}>
    <Section kind="audio" title={tr("音", "Audio")}><AudioMeters /></Section>
    <Section kind="camera" title={tr("カメラ", "Camera")}><CameraView /></Section>
    <ExtraSections />
  </div>);
}

/** Inputs as sub-tabs: the tab row has a fixed height and fixed tab widths (the dot slot is always there), so switching tabs moves nothing but the content under it. Read-only (Live) never disables the tabs or the dots. */
function InputTabs() {
  useSyncExternalStore(subscribeHandCamera, handCameraVersion, handCameraVersion); useCamAnalyses(); const st = useSense(); const list = useSections();
  const [cur, setCur] = useState<string>(() => { try { return window.localStorage.getItem("nodebase-inputs-tab") ?? "audio"; } catch { return "audio"; } });
  const dotA: SubTab["dot"] = !st.audio.on ? "off" : st.audio.level > 0.02 || st.audio.beat ? "active" : "on";
  const anyOn = st.camera.on || camList().some((a) => a.on()); const dotC: SubTab["dot"] = !anyOn ? "off" : st.camera.amount > 0.02 || camList().some((a) => a.on() && a.active?.()) ? "active" : "on";
  const tabs: SubTab[] = [{ id: "audio", ja: "音", en: "Audio", dot: dotA }, { id: "camera", ja: "カメラ", en: "Camera", dot: dotC }, ...list.map((d) => ({ id: d.id, ja: d.ja, en: d.en, ...(d.status ? { dot: d.status() } : {}) }))];
  const id = tabs.some((t) => t.id === cur) ? cur : "audio";
  const body = id === "audio" ? <Section kind="audio" title={tr("音", "Audio")}><AudioMeters /></Section> : id === "camera" ? <CameraTab /> : <section data-testid={`sense-section-${id}`} style={{ display: "flex", flexDirection: "column", gap: "var(--nb-space-1)" }}>{list.find((d) => d.id === id)?.render()}</section>;
  return <div style={{ display: "flex", flexDirection: "column", gap: "var(--nb-space-2)" }}>
    <SubTabs tabs={tabs} value={id} onChange={(v) => { setCur(v); try { window.localStorage.setItem("nodebase-inputs-tab", v); } catch { /* ignore */ } }} testId="inputs-tabs" ariaLabel={tr("入力", "Inputs")} />
    {body}
  </div>;
}
