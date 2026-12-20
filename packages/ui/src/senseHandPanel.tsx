// The hand-camera section of the Inputs panel and the plugin that adds the node `sense.hand`. Off at start; a person presses Start (the browser then asks for the camera).
// The picture area keeps the same height whether the camera runs or not, and the status line is always there, so nothing moves.
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Plugin } from "../../core/src";
import { ChoiceButton, IconButton } from "./Controls";
import { registerInputSection } from "./SensePanel";
import { listDevices } from "./senseInputs";
import { createHandNode, handAssets, handCameraState, handCameraVersion, handCameraVideo, handSource, setHandDevice, startHandCamera, stopHandCamera, subscribeHandCamera, type HandAssets, type HandStatus } from "./senseHand";
import { tr } from "./i18n";
import { ResizableFrame } from "./ResizableFrame";

const MSG: Record<HandStatus, [string, string]> = {
  idle: ["カメラは切れています。", "Camera off."], starting: ["起動中…", "Starting…"], running: ["手を 1 つ追っています。映像はこの端末の外に出ません。", "Tracking one hand. The picture stays on this device."],
  stopped: ["カメラは切れています。", "Camera off."], "no-camera": ["カメラがないか、許可されませんでした。", "No camera, or permission was refused."],
  unavailable: ["この版には MediaPipe がありません。", "MediaPipe is not available in this build."], "no-model": ["手のモデルファイルがありません（models/hand_landmarker.task）。", "Hand model file is missing (models/hand_landmarker.task)."],
};
function HandCamera({ assets }: { assets: () => HandAssets }) {
  useSyncExternalStore(subscribeHandCamera, handCameraVersion, handCameraVersion);
  const s = handCameraState(), video = useRef<HTMLVideoElement>(null), [devs, setDevs] = useState<{ id: string; label: string }[]>([]);
  useEffect(() => { let dead = false; const load = () => void listDevices("camera").then((d) => { if (!dead) setDevs(d); }); load(); navigator.mediaDevices?.addEventListener?.("devicechange", load); return () => { dead = true; navigator.mediaDevices?.removeEventListener?.("devicechange", load); }; }, [s.status]);
  // The camera keeps running when this section is hidden (its state is `handStatus()`); showing it again attaches the same picture.
  useEffect(() => { const v = handCameraVideo(); if (v && video.current && v.srcObject && video.current.srcObject !== v.srcObject) { video.current.srcObject = v.srcObject as MediaStream; void video.current.play?.(); } }, []);
  const on = s.status === "starting" || s.status === "running";
  const opts = [{ value: "", label: tr("既定の機器", "Default device") }, ...devs.map((d) => ({ value: d.id, label: d.label }))];
  const [ja, en] = MSG[s.status];
  return <div style={{ display: "flex", flexDirection: "column", gap: "var(--nb-space-1)" }}>
    <div style={{ display: "flex", alignItems: "center", gap: "var(--nb-space-2)", minHeight: "var(--nb-ctl-h)" }}>
      <IconButton pressed={on} testId="hand-toggle" icon="📷" label={on ? tr("カメラを止める（動作中）", "Stop the camera (running)") : tr("カメラを始める（停止中。映像はこの端末の外に出ません）", "Start the camera (stopped; the picture never leaves this device)")} onClick={() => { if (on) stopHandCamera(); else void startHandCamera(video.current!, assets()); }} />
      <div style={{ minWidth: 0, flex: 1, overflow: "hidden" }}><ChoiceButton value={s.deviceId} options={opts} onChange={(v) => setHandDevice(v)} testId="hand-device" /></div>
    </div>
    <div style={{ minHeight: "var(--nb-ctl-h)", color: "var(--nb-muted)" }} data-testid="hand-status">{tr(ja, en)}</div>
    <div style={{ minHeight: "var(--nb-ctl-h)", color: "var(--nb-muted)", fontVariantNumeric: "tabular-nums", whiteSpace: "pre", overflow: "hidden" }} data-testid="hand-stats">{s.status === "running" ? tr(`検出 ${String(s.stats.fps).padStart(2, " ")} コマ/秒 · ${String(s.stats.ms).padStart(3, " ")} ms · 手が見えた割合 ${String(Math.round(s.stats.seen * 100)).padStart(3, " ")}%`, `Detector ${String(s.stats.fps).padStart(2, " ")} fps · ${String(s.stats.ms).padStart(3, " ")} ms · hand found ${String(Math.round(s.stats.seen * 100)).padStart(3, " ")}%`) : ""}</div>
    <ResizableFrame id="hand" testId="hand-preview" defaultRem={16}>
      <video ref={video} muted playsInline style={{ width: "100%", height: "100%", transform: "scaleX(-1)", objectFit: "contain", display: "block", visibility: on ? "visible" : "hidden" }} />
    </ResizableFrame>
  </div>;
}
/** The plugin: adds the node `sense.hand` and the Inputs-panel section "Hand camera" (start / stop and the camera choice). `assets` gives the MediaPipe file URLs (default: next to the page). */
export function handPlugin(assets: () => HandAssets = () => handAssets(document.baseURI)): Plugin {
  return { id: "sense-hand", version: "0.2.0", name: "Hand input", description: "Webcam hand position, openness and pinch (MediaPipe) as the node sense.hand.",
    register(host) { host.registerNodeType(createHandNode(handSource)); registerInputSection({ id: "hand", ja: "手のカメラ", en: "Hand camera", order: 20, render: () => <HandCamera assets={assets} /> }); } };
}
