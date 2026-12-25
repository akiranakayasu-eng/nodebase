// The hand-camera section of the Inputs panel and the plugin that adds the node `sense.hand`. Off at start; a person presses Start (the browser then asks for the camera).
// The picture area keeps the same height whether the camera runs or not, and the status line is always there, so nothing moves.
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Plugin } from "../../core/src";
import { ChoiceButton, ToggleButton } from "./Controls";
import { registerCameraAnalysis } from "./SensePanel";
import { registerCameraOverlay, type CameraMapper } from "./cameraOverlay";
import { createHandNode, HAND_BONES, handAssets, handCameraState, handCameraVersion, handSource, setHandMax, setHandSwapSides, startHandCamera, stopHandCamera, subscribeHandCamera, type HandAssets, type HandStatus } from "./senseHand";
import { tr } from "./i18n";

const MSG: Record<HandStatus, [string, string]> = {
  idle: ["カメラは切れています。", "Camera off."], starting: ["起動中…", "Starting…"], running: ["手を 1 つ追っています。映像はこの端末の外に出ません。", "Tracking one hand. The picture stays on this device."],
  stopped: ["カメラは切れています。", "Camera off."], "no-camera": ["カメラがないか、許可されませんでした。", "No camera, or permission was refused."],
  unavailable: ["この版には MediaPipe がありません。", "MediaPipe is not available in this build."], "no-model": ["手のモデルファイルがありません（models/hand_landmarker.task）。", "Hand model file is missing (models/hand_landmarker.task)."],
};
/** The hands over the picture, as an overlay layer ("Skeleton", its own On/Off and opacity): bones and points through the picture's mapping. Hand 1 in the accent colour, the others in the text colour. */
function drawHands(g: CanvasRenderingContext2D, m: CameraMapper): void {
  const cs = getComputedStyle(g.canvas);
  for (const h of handSource.hands()) {
    const p = h.points; if (p.length < 42) continue;
    const P = (i: number) => m.pt(p[i * 2], p[i * 2 + 1]), col = h.slot === 1 ? cs.color : cs.getPropertyValue("--nb-fg").trim() || cs.color;
    g.strokeStyle = col; g.fillStyle = col; const k = Math.max(1, m.w / 320); g.lineWidth = 2 * k;
    for (const [a, b] of HAND_BONES) { const A = P(a), B = P(b); g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.stroke(); }
    for (let i = 0; i < 21; i++) { const q = P(i); g.beginPath(); g.arc(q[0], q[1], (i % 4 === 0 && i > 0 ? 4 : 2.5) * k, 0, Math.PI * 2); g.fill(); }
    const w = P(0); g.font = `${parseFloat(cs.fontSize) * k}px sans-serif`; g.fillText(`${h.slot}${h.side === "left" ? " L" : h.side === "right" ? " R" : ""}`, w[0] + 6, w[1] + 14);
  }
}
const f2 = (v: number) => v.toFixed(2).padStart(5, " ");
/** One row for each hand the camera looks for (fixed count, so nothing moves): slot, side, and the numbers `sense.hand` gives now. */
function HandNumbers({ rows }: { rows: number }) {
  const [, setN] = useState(0); useEffect(() => { const t = setInterval(() => setN((n) => n + 1), 100); return () => clearInterval(t); }, []);
  const list = handSource.hands(), any = list.length > 0;
  return <div data-testid="hand-numbers" style={{ fontVariantNumeric: "tabular-nums", whiteSpace: "pre", overflow: "hidden" }}>
    {Array.from({ length: rows }, (_, i) => { const h = list.find((x) => x.slot === i + 1);
      return <div key={i} data-testid={`hand-numbers-${i + 1}`} style={{ minHeight: "var(--nb-ctl-h)", color: h ? "var(--nb-fg)" : "var(--nb-muted)" }}>{h ? `${i + 1}${h.side === "left" ? " L" : h.side === "right" ? " R" : "  "}  x ${f2(h.f.x)}  y ${f2(h.f.y)}  ${tr("開き", "open")} ${f2(h.f.openness)}  ${tr("つまみ", "pinch")} ${f2(h.f.pinch)}` : `${i + 1}   ${i === 0 && !any ? tr("手が見えません（x y 開き つまみ はここに出ます）", "No hand seen (x, y, open, pinch show here)") : "—"}`}</div>; })}
  </div>;
}
const handOn = () => { const t = handCameraState().status; return t === "starting" || t === "running"; };
/** The detector read-out and the numbers, shown under the Hand row while it is on. */
function HandDetail() {
  useSyncExternalStore(subscribeHandCamera, handCameraVersion, handCameraVersion);
  const s = handCameraState();
  return <>
    <div style={{ minHeight: "var(--nb-ctl-h)", color: "var(--nb-muted)", fontVariantNumeric: "tabular-nums", whiteSpace: "pre", overflow: "hidden" }} data-testid="hand-stats">{s.status === "running" ? tr(`検出 ${String(s.stats.fps).padStart(2, " ")} コマ/秒 · ${String(s.stats.ms).padStart(3, " ")} ms · 手が見えた割合 ${String(Math.round(s.stats.seen * 100)).padStart(3, " ")}%`, `Detector ${String(s.stats.fps).padStart(2, " ")} fps · ${String(s.stats.ms).padStart(3, " ")} ms · hand found ${String(Math.round(s.stats.seen * 100)).padStart(3, " ")}%`) : ""}</div>
    <div style={{ display: "flex", alignItems: "center", gap: "var(--nb-space-2)", minHeight: "var(--nb-ctl-h)" }}><span style={{ color: "var(--nb-muted)", flex: "0 0 5.5rem" }}>{tr("手の数", "Hands")}</span>
      <div style={{ minWidth: 0, flex: 1, overflow: "hidden" }}><ChoiceButton value={String(s.maxHands)} options={[1, 2, 3, 4, 6, 8].map((n) => ({ value: String(n), label: String(n) }))} onChange={(v) => setHandMax(Number(v))} testId="hand-max" /></div></div>
    <div style={{ display: "flex", alignItems: "center", gap: "var(--nb-space-2)", minHeight: "var(--nb-ctl-h)" }}><span style={{ color: "var(--nb-muted)", flex: "0 0 5.5rem" }}>{tr("左右", "Sides")}</span>
      <ToggleButton testId="hand-swap" on={s.swapSides} onToggle={() => setHandSwapSides(!s.swapSides)} title={tr("モデルの Left / Right を入れ替える（既定: オン）。自分の左手が右と出るときは切り替える", "Swap the model's Left / Right (default off). Turn it on if your left hand shows as right")}>{tr("左右を入れ替え", "Swap L/R")}</ToggleButton></div>
    <HandNumbers rows={s.maxHands} />
  </>;
}
/** The plugin: adds the node `sense.hand` and the row "Hand" of the Inputs Camera tab (On/Off, state, detector numbers, the skeleton over the shared picture). `assets` gives the MediaPipe file URLs (default: next to the page). */
export function handPlugin(assets: () => HandAssets = () => handAssets(document.baseURI)): Plugin {
  return { id: "sense-hand", version: "0.2.0", name: "Hand input", description: "Webcam hand position, openness and pinch (MediaPipe) as the node sense.hand.",
    register(host) { host.registerNodeType(createHandNode(handSource)); registerCameraOverlay({ id: "skeleton", ja: "骨格", en: "Skeleton", order: 10, draw: drawHands });
      registerCameraAnalysis({ id: "hand", onTestId: "hand-toggle", ja: "手", en: "Hand", order: 20, on: handOn,
      setOn: (on) => { if (on) void startHandCamera(null, assets()); else stopHandCamera(); },
      status: () => { const [ja, en] = MSG[handCameraState().status]; return tr(ja, en); }, render: () => <HandDetail />, active: () => handSource.count() > 0 });
    } };
}
