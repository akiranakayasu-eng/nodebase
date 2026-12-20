// The hand-camera section of the Inputs panel and the plugin that adds the node `sense.hand`. Off at start; a person presses Start (the browser then asks for the camera).
// The picture area keeps the same height whether the camera runs or not, and the status line is always there, so nothing moves.
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Plugin } from "../../core/src";
import { ChoiceButton, IconButton } from "./Controls";
import { registerInputSection } from "./SensePanel";
import { listDevices } from "./senseInputs";
import { createHandNode, HAND_BONES, handAssets, handCameraState, handCameraVersion, handCameraVideo, handSource, setHandDevice, startHandCamera, stopHandCamera, subscribeHandCamera, type HandAssets, type HandStatus } from "./senseHand";
import { tr } from "./i18n";
import { ResizableFrame } from "./ResizableFrame";

const MSG: Record<HandStatus, [string, string]> = {
  idle: ["カメラは切れています。", "Camera off."], starting: ["起動中…", "Starting…"], running: ["手を 1 つ追っています。映像はこの端末の外に出ません。", "Tracking one hand. The picture stays on this device."],
  stopped: ["カメラは切れています。", "Camera off."], "no-camera": ["カメラがないか、許可されませんでした。", "No camera, or permission was refused."],
  unavailable: ["この版には MediaPipe がありません。", "MediaPipe is not available in this build."], "no-model": ["手のモデルファイルがありません（models/hand_landmarker.task）。", "Hand model file is missing (models/hand_landmarker.task)."],
};
/** The hand over the picture: bones and points in the picture's own (mirrored) view, drawn about 20 times a second. */
function HandOverlay() {
  const cv = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const t = setInterval(() => {
      const c = cv.current, g = c?.getContext("2d"); if (!c || !g) return; g.clearRect(0, 0, c.width, c.height);
      const p = handSource.points(); if (p.length < 42) return;
      const W = c.width, H = c.height, X = (i: number) => (1 - p[i * 2]) * W, Y = (i: number) => p[i * 2 + 1] * H, col = getComputedStyle(c).color;
      g.strokeStyle = col; g.fillStyle = col; g.lineWidth = 2;
      for (const [a, b] of HAND_BONES) { g.beginPath(); g.moveTo(X(a), Y(a)); g.lineTo(X(b), Y(b)); g.stroke(); }
      for (let i = 0; i < 21; i++) { g.beginPath(); g.arc(X(i), Y(i), i % 4 === 0 && i > 0 ? 4 : 2.5, 0, Math.PI * 2); g.fill(); }
    }, 50);
    return () => clearInterval(t);
  }, []);
  return <canvas ref={cv} width={320} height={240} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none", color: "var(--nb-accent)" }} />;
}
const f2 = (v: number) => v.toFixed(2).padStart(5, " ");
/** The numbers the node `sense.hand` gives now (what a graph reads): x, y, open, pinch; fixed width. */
function HandNumbers() {
  const [, setN] = useState(0); useEffect(() => { const t = setInterval(() => setN((n) => n + 1), 100); return () => clearInterval(t); }, []);
  const h = handSource.get();
  return <div style={{ minHeight: "var(--nb-ctl-h)", color: h.present ? "var(--nb-fg)" : "var(--nb-muted)", fontVariantNumeric: "tabular-nums", whiteSpace: "pre", overflow: "hidden" }} data-testid="hand-numbers">
    {h.present ? `x ${f2(h.x)}  y ${f2(h.y)}  ${tr("開き", "open")} ${f2(h.openness)}  ${tr("つまみ", "pinch")} ${f2(h.pinch)}` : tr("手が見えません（x y 開き つまみ はここに出ます）", "No hand seen (x, y, open, pinch show here)")}
  </div>;
}
function HandCamera({ assets }: { assets: () => HandAssets }) {
  useSyncExternalStore(subscribeHandCamera, handCameraVersion, handCameraVersion);
  const s = handCameraState(), video = useRef<HTMLVideoElement>(null), [devs, setDevs] = useState<{ id: string; label: string }[]>([]);
  useEffect(() => { let dead = false; const load = () => void listDevices("camera").then((d) => { if (!dead) setDevs(d); }); load(); navigator.mediaDevices?.addEventListener?.("devicechange", load); return () => { dead = true; navigator.mediaDevices?.removeEventListener?.("devicechange", load); }; }, [s.status]);
  // The detector reads its own picture element that lives outside this section, so it keeps running when another tab is shown (its state is `handStatus()`).
  // This section only shows the same picture: attach it whenever the camera is running.
  useEffect(() => { const v = handCameraVideo(); if (v && video.current && v.srcObject && video.current.srcObject !== v.srcObject) { video.current.srcObject = v.srcObject as MediaStream; void video.current.play?.(); } }, [s.status]);
  const on = s.status === "starting" || s.status === "running";
  const opts = [{ value: "", label: tr("既定の機器", "Default device") }, ...devs.map((d) => ({ value: d.id, label: d.label }))];
  const [ja, en] = MSG[s.status];
  return <div style={{ display: "flex", flexDirection: "column", gap: "var(--nb-space-1)" }}>
    <div style={{ display: "flex", alignItems: "center", gap: "var(--nb-space-2)", minHeight: "var(--nb-ctl-h)" }}>
      <IconButton pressed={on} testId="hand-toggle" icon="📷" label={on ? tr("カメラを止める（動作中）", "Stop the camera (running)") : tr("カメラを始める（停止中。映像はこの端末の外に出ません）", "Start the camera (stopped; the picture never leaves this device)")} onClick={() => { if (on) stopHandCamera(); else void startHandCamera(null, assets()); }} />
      <div style={{ minWidth: 0, flex: 1, overflow: "hidden" }}><ChoiceButton value={s.deviceId} options={opts} onChange={(v) => setHandDevice(v)} testId="hand-device" /></div>
    </div>
    <div style={{ minHeight: "var(--nb-ctl-h)", color: "var(--nb-muted)" }} data-testid="hand-status">{tr(ja, en)}</div>
    <div style={{ minHeight: "var(--nb-ctl-h)", color: "var(--nb-muted)", fontVariantNumeric: "tabular-nums", whiteSpace: "pre", overflow: "hidden" }} data-testid="hand-stats">{s.status === "running" ? tr(`検出 ${String(s.stats.fps).padStart(2, " ")} コマ/秒 · ${String(s.stats.ms).padStart(3, " ")} ms · 手が見えた割合 ${String(Math.round(s.stats.seen * 100)).padStart(3, " ")}%`, `Detector ${String(s.stats.fps).padStart(2, " ")} fps · ${String(s.stats.ms).padStart(3, " ")} ms · hand found ${String(Math.round(s.stats.seen * 100)).padStart(3, " ")}%`) : ""}</div>
    <ResizableFrame id="hand" testId="hand-preview" defaultRem={16}>
      <video ref={video} muted playsInline style={{ width: "100%", height: "100%", transform: "scaleX(-1)", objectFit: "contain", display: "block", visibility: on ? "visible" : "hidden" }} />
      <HandOverlay />
    </ResizableFrame>
    <HandNumbers />
  </div>;
}
/** The plugin: adds the node `sense.hand` and the Inputs-panel section "Hand camera" (start / stop and the camera choice). `assets` gives the MediaPipe file URLs (default: next to the page). */
export function handPlugin(assets: () => HandAssets = () => handAssets(document.baseURI)): Plugin {
  return { id: "sense-hand", version: "0.2.0", name: "Hand input", description: "Webcam hand position, openness and pinch (MediaPipe) as the node sense.hand.",
    register(host) { host.registerNodeType(createHandNode(handSource)); registerInputSection({ id: "hand", ja: "手のカメラ", en: "Hand camera", order: 20, render: () => <HandCamera assets={assets} /> }); } };
}
