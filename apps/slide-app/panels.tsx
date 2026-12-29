// Slide Extractor panels (app side). Generic pieces (the transport preview, the staged progress bar, the step list) are kept apart in the `Generic*` components
// below so that they can move into @nodebase/ui through a base PR; nothing here is copied into the base.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { reactPanel, ActionButton, PrimaryButton, FileDrop, ToggleButton, ChoiceButton, StatusButton, FieldRow, MonoValue, TextField, SubTabs, tr, useLang } from "../../packages/ui/src";
import { useEngine, pickVideo, openVideo, setRoi, setWithSubs, setSensitivity, detect, cancel, exportAll, exportFiles, editSlides, addSlideAt, editCue, seekTo, wire, type State } from "./engine";

const mmss = (t: number): string => { const s = Math.floor(t); return `${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor(s / 60) % 60).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`; };
let currentTime = 0;
const VIDEO_EXT = [".mp4", ".mov", ".m4v", ".mkv", ".avi", ".webm"];

// ---- generic parts (to move into the base) ----
/** A step in a flow: number, title, one line of explanation, then the controls. */
function GenericStep({ n, title, what, children }: { n: number; title: string; what: string; children?: ReactNode }) {
  return <section style={{ display: "grid", gap: "var(--nb-space-1)", paddingBottom: "var(--nb-space-2)", borderBottom: "var(--nb-border-w) solid var(--nb-line)" }}>
    <div style={{ fontWeight: 600 }}><span style={{ color: "var(--nb-accent)" }}>{n}</span> {title}</div>
    <div style={{ color: "var(--nb-muted)", fontSize: "var(--nb-font-small)" }}>{what}</div>
    {children}
  </section>;
}
/** A progress bar with a stage name; its height and the label width never change. */
function GenericStagedProgress({ stage, ratio, labels }: { stage: string; ratio: number; labels: Record<string, string> }) {
  return <div style={{ display: "flex", alignItems: "center", gap: "var(--nb-space-2)", minHeight: "var(--nb-ctl-h)" }}>
    <span style={{ flex: "0 0 9em", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", color: "var(--nb-muted)" }}>{labels[stage] ?? ""}</span>
    <div role="progressbar" aria-valuenow={Math.round(ratio * 100)} style={{ flex: "1 1 auto", height: "var(--nb-space-2)", background: "var(--nb-line)", borderRadius: "var(--nb-radius-sm)", overflow: "hidden" }}>
      <div style={{ width: `${Math.round(ratio * 100)}%`, height: "100%", background: "var(--nb-accent)" }} />
    </div>
    <MonoValue chars={4}>{Math.round(ratio * 100)}%</MonoValue>
  </div>;
}

// ---- steps ----
const SENS = [{ value: 0.006, label: tr("高（小さな変化も拾う）", "High (small changes)") }, { value: 0.012, label: tr("標準", "Normal") }, { value: 0.025, label: tr("低（大きな変化だけ）", "Low (big changes only)") }];
function Steps({ s }: { s: State }) {
  useLang();
  const ready = !!s.path && !!s.info;
  const hasCues = s.cues.length > 0;
  const stageLabels = { idle: "", slides: tr("① スライド検出", "1 Slides"), subtitles: tr("② 字幕を文字起こし", "2 Subtitles") };
  return <div style={{ display: "grid", gap: "var(--nb-space-2)" }}>
    <GenericStep n={1} title={tr("動画を開く", "Open a video")} what={tr("mp4 / mov を選びます。字幕帯を自動で探します。", "Pick an mp4 / mov. The subtitle band is found automatically.")}>
      <FieldRow label={tr("動画", "Video")} labelWidth={5}><ActionButton onClick={pickVideo} testId="slide-open">{tr("動画を開く…", "Open video…")}</ActionButton><span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "var(--nb-muted)" }}>{s.path ? s.path.split("/").pop() : ""}</span></FieldRow>
      <FieldRow label={tr("字幕帯", "Subtitle band")} labelWidth={5}><span style={{ color: "var(--nb-muted)" }}>{s.info ? (s.info.subtitle_band ? tr("見つかった（プレビューの橙の帯）", "found (orange band in the preview)") : tr("見つからない", "not found")) : "—"}</span></FieldRow>
    </GenericStep>
    <GenericStep n={2} title={tr("検出する範囲を決める", "Set the detection area")} what={tr("プレビューをドラッグして囲みます。字幕や人物を外すと精度が上がります。書き出す画像は常に画面全体です。", "Drag on the preview. Leaving out subtitles or the speaker improves accuracy. Exported images are always the full frame.")}>
      <FieldRow label={tr("範囲", "Area")} labelWidth={5}><span style={{ color: "var(--nb-muted)" }}>{s.roi ? s.roi.map((v) => Math.round(v * 100)).join(", ") + " %" : tr("画面全体（字幕帯を除く）", "Whole frame (without the subtitle band)")}</span><ActionButton onClick={() => setRoi(null)} disabled={!s.roi}>{tr("戻す", "Reset")}</ActionButton></FieldRow>
    </GenericStep>
    <GenericStep n={3} title={tr("検出する", "Detect")} what={tr("スライドの切り替わりを探し、チェックがあれば字幕もまとめて文字起こしします。ファイルはまだ作りません。", "Finds slide changes and, if checked, transcribes the subtitles in the same run. No files are written yet.")}>
      <FieldRow label={tr("字幕", "Subtitles")} labelWidth={5}><ToggleButton on={s.withSubs} onToggle={() => setWithSubs(!s.withSubs)} disabled={s.running} testId="slide-subs">{tr("字幕も文字起こしする", "Also transcribe subtitles")}</ToggleButton></FieldRow>
      <FieldRow label={tr("感度", "Sensitivity")} labelWidth={5}><ChoiceButton value={s.sensitivity} options={SENS} onChange={setSensitivity} disabled={s.running} width="14em" /></FieldRow>
      <FieldRow label="" labelWidth={5}>
        <PrimaryButton labels={[tr("検出する", "Detect"), tr("中止", "Cancel")]} onClick={s.running ? cancel : detect} disabled={!s.running && !ready} testId="slide-detect">{s.running ? tr("中止", "Cancel") : tr("検出する", "Detect")}</PrimaryButton>
      </FieldRow>
      <GenericStagedProgress stage={s.stage} ratio={s.stage === "idle" ? (s.slides.length ? 1 : 0) : s.ratio} labels={stageLabels} />
      {s.error && <div style={{ color: "var(--nb-warn)" }}>{s.error}</div>}
    </GenericStep>
    <GenericStep n={4} title={tr("確認して直す", "Review and fix")} what={tr("下のタブで、スライドと字幕を確かめます。不要なものは削除、足りないスライドは動画を止めて「今の位置を追加」、字幕は文字を直せます。", "Use the tabs below. Delete what you do not need, add a missing slide at the paused position, and edit subtitle text.")} />
    <GenericStep n={5} title={tr("書き出す", "Export")} what={tr("書き出し先のフォルダを選ぶと、次のファイルを作ります。", "Choose a folder; these files are written.")}>
      <FieldRow label="" labelWidth={5}>
        <PrimaryButton labels={[tr("画像・PDF・Markdown・字幕を書き出す…", "Export images, PDF, Markdown and subtitles…"), tr("画像・PDF・Markdown を書き出す…", "Export images, PDF and Markdown…")]} onClick={exportAll} disabled={!s.slides.length || s.running} testId="slide-export">{hasCues ? tr("画像・PDF・Markdown・字幕を書き出す…", "Export images, PDF, Markdown and subtitles…") : tr("画像・PDF・Markdown を書き出す…", "Export images, PDF and Markdown…")}</PrimaryButton>
      </FieldRow>
      <div style={{ color: "var(--nb-muted)", fontSize: "var(--nb-font-small)" }}>{exportFiles(hasCues).join("  ·  ")}</div>
      {!hasCues && <div style={{ color: "var(--nb-muted)", fontSize: "var(--nb-font-small)" }}>{tr("字幕のファイルは、字幕を文字起こししたときだけ作られます。画像の中の字幕の文字は、そのまま写ります。", "Subtitle files are written only when subtitles were transcribed. Subtitle text burned into the picture stays in the images.")}</div>}
      {s.exported && <div style={{ color: "var(--nb-accent)" }}>{tr("書き出しました: ", "Exported: ")}{s.message}</div>}
    </GenericStep>
  </div>;
}

// ---- preview ----
function Preview({ s }: { s: State }) {
  const v = useRef<HTMLVideoElement>(null); const box = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<[number, number] | null>(null); const [cur, setCur] = useState<[number, number] | null>(null);
  useEffect(() => { if (s.seek !== null && v.current) { v.current.currentTime = s.seek; } }, [s.seek]);
  const empty = <div style={{ height: "100%", display: "grid", placeItems: "center", alignContent: "center", gap: "var(--nb-space-3)", color: "var(--nb-muted)", textAlign: "center" }}>
    <div>{tr("ここに動画（mp4 / mov）をドラッグ＆ドロップ", "Drag and drop a video (mp4 / mov) here")}</div>
    <PrimaryButton onClick={pickVideo} testId="slide-open-main">{tr("動画を開く…", "Open video…")}</PrimaryButton>
  </div>;
  if (!s.path) return <FileDrop accept={VIDEO_EXT} onPath={openVideo} testId="slide-drop">{empty}</FileDrop>;
  const frac = (e: React.PointerEvent): [number, number] => { const r = box.current!.getBoundingClientRect(); return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))]; };
  const roi = drag && cur ? [Math.min(drag[0], cur[0]), Math.min(drag[1], cur[1]), Math.abs(drag[0] - cur[0]), Math.abs(drag[1] - cur[1])] as [number, number, number, number] : s.roi;
  const band = s.info?.subtitle_band; const ratio = s.info ? s.info.width / s.info.height : 16 / 9;
  return <FileDrop accept={VIDEO_EXT} onPath={openVideo} testId="slide-drop">
    <div style={{ display: "flex", flexDirection: "column", height: "100%", gap: "var(--nb-space-2)", padding: "var(--nb-space-2)", boxSizing: "border-box" }}>
      <div style={{ flex: "1 1 0", minHeight: 0, containerType: "size", display: "grid", placeItems: "center" }}>
        <div ref={box} style={{ position: "relative", width: `min(100cqw, calc(100cqh * ${ratio}))`, aspectRatio: String(ratio), background: "var(--nb-panel)" }}>
          <video ref={v} src={"file://" + encodeURI(s.path)} preload="auto" controls={false} onTimeUpdate={(e) => { currentTime = e.currentTarget.currentTime; }} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} data-testid="slide-video" />
          {band && <div style={{ position: "absolute", left: 0, right: 0, top: `${band[0] * 100}%`, height: `${(band[1] - band[0]) * 100}%`, background: "color-mix(in srgb, var(--nb-warn) 30%, transparent)", pointerEvents: "none" }} />}
          {roi && roi[2] > 0 && <div style={{ position: "absolute", left: `${roi[0] * 100}%`, top: `${roi[1] * 100}%`, width: `${roi[2] * 100}%`, height: `${roi[3] * 100}%`, border: "var(--nb-border-w) solid var(--nb-accent)", pointerEvents: "none" }} />}
          <div onPointerDown={(e) => { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); const p = frac(e); setDrag(p); setCur(p); }} onPointerMove={(e) => { if (drag) setCur(frac(e)); }}
            onPointerUp={() => { if (drag && cur && Math.abs(drag[0] - cur[0]) > 0.05 && Math.abs(drag[1] - cur[1]) > 0.05) setRoi([Math.min(drag[0], cur[0]), Math.min(drag[1], cur[1]), Math.abs(drag[0] - cur[0]), Math.abs(drag[1] - cur[1])]); setDrag(null); setCur(null); }}
            style={{ position: "absolute", inset: 0, cursor: "crosshair" }} data-testid="slide-roi" />
        </div>
      </div>
      <Transport video={v} />
    </div>
  </FileDrop>;
}
/** play / pause, seek and the time: a generic transport for a <video>. */
function Transport({ video }: { video: React.RefObject<HTMLVideoElement | null> }) {
  const [t, setT] = useState(0); const [d, setD] = useState(0); const [playing, setPlaying] = useState(false);
  useEffect(() => { const el = video.current; if (!el) return; const a = () => { setT(el.currentTime); setD(el.duration || 0); setPlaying(!el.paused); };
    a(); const evs = ["timeupdate", "loadedmetadata", "durationchange", "play", "pause", "seeked"]; evs.forEach((e) => el.addEventListener(e, a)); return () => evs.forEach((e) => el.removeEventListener(e, a)); }, [video]);
  return <div style={{ display: "flex", alignItems: "center", gap: "var(--nb-space-2)", width: "100%" }}>
    <StatusButton labels={[tr("▶ 再生", "▶ Play"), tr("❚❚ 停止", "❚❚ Pause")]} onClick={() => { const el = video.current; if (el) { if (el.paused) void el.play(); else el.pause(); } }} testId="slide-play">{playing ? tr("❚❚ 停止", "❚❚ Pause") : tr("▶ 再生", "▶ Play")}</StatusButton>
    <input type="range" min={0} max={d || 1} step={0.1} value={t} onChange={(e) => { if (video.current) video.current.currentTime = Number(e.target.value); }} style={{ flex: "1 1 auto" }} aria-label="seek" />
    <MonoValue chars={20}>{mmss(t)} / {mmss(d)}</MonoValue>
  </div>;
}

// ---- results ----
function Results({ s }: { s: State }) {
  const [sel, setSel] = useState<Set<number>>(new Set()); useLang();
  return <div style={{ display: "grid", gap: "var(--nb-space-1)" }}>
    <SubTabs storageKey="slide.results.tab" defaultValue="slides" tabs={[{ id: "slides", ja: `スライド (${s.slides.length})`, en: `Slides (${s.slides.length})` }, { id: "subs", ja: `字幕 (${s.cues.length})`, en: `Subtitles (${s.cues.length})` }]}
      onChange={() => setSel(new Set())} testId="slide-tabs" />
    <ResultsBody s={s} sel={sel} setSel={setSel} />
  </div>;
}
function ResultsBody({ s, sel, setSel }: { s: State; sel: Set<number>; setSel(v: Set<number>): void }) {
  const tab = (typeof localStorage !== "undefined" && localStorage.getItem("slide.results.tab")) || "slides"; useLang();
  if (tab === "subs") {
    if (!s.cues.length) return <div style={{ color: "var(--nb-muted)" }}>{s.withSubs ? tr("検出すると、ここに字幕が出ます。", "Subtitles appear here after Detect.") : tr("「字幕も文字起こしする」をオンにして検出すると、ここに字幕が出ます。", "Turn on “Also transcribe subtitles” and Detect to see subtitles here.")}</div>;
    return <div style={{ display: "grid", gap: "var(--nb-space-1)" }}>{s.cues.map((c) => <div key={c.index} style={{ display: "flex", alignItems: "center", gap: "var(--nb-space-2)" }}>
      <button type="button" onClick={() => seekTo(c.start)} style={{ flex: "0 0 auto", border: 0, background: "transparent", color: "var(--nb-accent)", cursor: "pointer", font: "inherit" }}><MonoValue chars={8}>{mmss(c.start)}</MonoValue></button>
      <TextField value={c.text} onCommit={(v) => editCue(c.index, v)} ariaLabel="subtitle" /></div>)}</div>;
  }
  if (!s.slides.length) return <div style={{ color: "var(--nb-muted)" }}>{tr("検出すると、ここにスライドが並びます。", "Slides appear here after Detect.")}</div>;
  return <div style={{ display: "grid", gap: "var(--nb-space-2)" }}>
    <div style={{ display: "flex", gap: "var(--nb-space-2)" }}>
      <ActionButton onClick={() => { editSlides([...sel]); setSel(new Set()); }} disabled={!sel.size} testId="slide-delete">{tr("選んだスライドを削除", "Delete selected")}</ActionButton>
      <ActionButton onClick={() => addSlideAt(currentTime)} testId="slide-add">{tr("今の位置を追加", "Add current frame")}</ActionButton>
    </div>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(12em, 1fr))", gap: "var(--nb-space-2)" }}>{s.slides.map((sl) => {
      const on = sel.has(sl.index);
      return <figure key={sl.index} style={{ margin: 0, outline: on ? "var(--nb-border-w) solid var(--nb-accent)" : "none" }}>
        <img src={sl.thumb} alt="" style={{ width: "100%", display: "block", cursor: "pointer" }} onClick={(e) => { const n = new Set(sel); if (e.shiftKey || e.metaKey) { if (n.has(sl.index)) n.delete(sl.index); else n.add(sl.index); setSel(n); } else seekTo(sl.time); }} />
        <figcaption style={{ display: "flex", justifyContent: "space-between" }}><MonoValue chars={8}>{mmss(sl.time)}</MonoValue><label><input type="checkbox" checked={on} onChange={() => { const n = new Set(sel); if (n.has(sl.index)) n.delete(sl.index); else n.add(sl.index); setSel(n); }} /></label></figcaption>
      </figure>; })}</div>
  </div>;
}

const Wired = ({ children }: { children(s: State): ReactNode }) => { wire(); return <>{children(useEngine())}</>; };
export const stepsPanel = () => reactPanel({ id: "slide.steps", title: "Steps", icon: "☰", minSize: { w: 240, h: 200 } }, () => <Wired>{(s) => <Steps s={s} />}</Wired>);
export const previewPanel = () => reactPanel({ id: "slide.preview", title: "Preview", icon: "▶", minSize: { w: 320, h: 200 } }, () => <Wired>{(s) => <Preview s={s} />}</Wired>);
export const resultsPanel = () => reactPanel({ id: "slide.results", title: "Results", icon: "▦", minSize: { w: 320, h: 120 } }, () => <Wired>{(s) => <Results s={s} />}</Wired>);
