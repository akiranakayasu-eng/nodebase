// The hand-camera section of the Inputs panel and the plugin that adds the node `sense.hand`. Off at start; a person presses Start (the browser then asks for the camera).
// The picture area keeps the same height whether the camera runs or not, and the status line is always there, so nothing moves.
import { useEffect, useRef, useState } from "react";
import type { Plugin } from "../../core/src";
import { ActionButton } from "./Controls";
import { registerInputSection } from "./SensePanel";
import { createHandNode, handAssets, handSource, startHandTracker, type HandAssets, type HandStatus } from "./senseHand";
import { tr } from "./i18n";
import { ResizableFrame } from "./ResizableFrame";

const MSG: Record<HandStatus, [string, string]> = {
  idle: ["カメラは切れています。", "Camera off."], starting: ["起動中…", "Starting…"], running: ["手を 1 つ追っています。映像はこの端末の外に出ません。", "Tracking one hand. The picture stays on this device."],
  stopped: ["カメラは切れています。", "Camera off."], "no-camera": ["カメラがないか、許可されませんでした。", "No camera, or permission was refused."],
  unavailable: ["この版には MediaPipe がありません。", "MediaPipe is not available in this build."], "no-model": ["手のモデルファイルがありません（models/hand_landmarker.task）。", "Hand model file is missing (models/hand_landmarker.task)."],
};
function HandCamera({ assets }: { assets: () => HandAssets }) {
  const [status, setStatus] = useState<HandStatus>("idle"), video = useRef<HTMLVideoElement>(null), tr_ = useRef<{ stop(): void } | null>(null);
  useEffect(() => () => tr_.current?.stop(), []);
  const on = status === "starting" || status === "running";
  const toggle = async () => { if (on) { tr_.current?.stop(); tr_.current = null; return; } tr_.current = await startHandTracker({ video: video.current!, ...assets(), onStatus: (s) => setStatus(s) }); };
  const [ja, en] = MSG[status];
  return <div style={{ display: "flex", flexDirection: "column", gap: "var(--nb-space-1)" }}>
    <ActionButton onClick={() => { void toggle(); }} testId="hand-toggle">{on ? tr("カメラを止める", "Stop camera") : tr("カメラを始める", "Start camera")}</ActionButton>
    <div style={{ minHeight: "var(--nb-ctl-h)", color: "var(--nb-muted)" }} data-testid="hand-status">{tr(ja, en)}</div>
    <ResizableFrame id="hand" testId="hand-preview" defaultRem={16}>
      <video ref={video} muted playsInline style={{ width: "100%", height: "100%", transform: "scaleX(-1)", objectFit: "contain", display: "block", visibility: on ? "visible" : "hidden" }} />
    </ResizableFrame>
  </div>;
}
/** The plugin: adds the node `sense.hand` and the Inputs-panel section "Hand camera". `assets` gives the MediaPipe file URLs (default: next to the page). */
export function handPlugin(assets: () => HandAssets = () => handAssets(document.baseURI)): Plugin {
  return { id: "sense-hand", version: "0.1.0", name: "Hand input", description: "Webcam hand position, openness and pinch (MediaPipe) as the node sense.hand.",
    register(host) { host.registerNodeType(createHandNode(handSource)); registerInputSection({ id: "hand", ja: "手のカメラ", en: "Hand camera", order: 20, render: () => <HandCamera assets={assets} /> }); } };
}
