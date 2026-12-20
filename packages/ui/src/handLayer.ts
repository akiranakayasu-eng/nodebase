// The virtual hand layer of a 3D view: the hands the camera sees, drawn as skeletons in the app's 3D space. Renderer-agnostic: the base turns the 21 world points of
// every hand in view into 3D skeletons (one colour per hand slot) and draws them with whatever projection the app's view already has; the app only says WHERE a hand
// is in its space (`place`). On / off is a kept setting with one command (menu View) so every app's 3D view switches the same way.
// 3D 表示の仮想の手: カメラが見ている手（複数可）の 21 点を、アプリの 3D 空間に骨格として描く。アプリは「手の位置の対応づけ」(place) を渡すだけ。ON/OFF は保存される。
import { handSource, HAND_BONES, type HandView } from "./senseHand";
import { registerCommand, notifyCommands } from "./commands";
import { familyPalette } from "./theme";
import { tr } from "./i18n";

export type V3 = [number, number, number];
/** Where a hand sits in the app's 3D space: `origin` is where the wrist goes; `scale` multiplies the hand's own metres (1 = life size); `mirror` flips left-right (a hand seen by a webcam looks like a mirror; default true). */
export interface HandPlace { origin: V3; scale?: number; mirror?: boolean }
export interface HandPose3D { slot: number; side: "left" | "right" | ""; /** CSS colour of this hand */ color: string; /** the 21 points in the app's space */ joints: V3[]; bones: [number, number][] }
export interface HandLayerOptions {
  /** Where each hand goes (the app's mapping, e.g. from the wrist's place in the picture). Default: the wrist at the origin, life size. */
  place?(h: HandView): HandPlace;
  /** One colour per hand slot (cycled). Default: the base's family palette. */
  colors?: readonly string[];
}

/** The 3D skeletons of the hands in `hands` (default: every hand in view now). Joints are the hand's world points (x right, y DOWN, z toward the camera in MediaPipe) turned to y UP and moved by `place`. */
export function handPoses(o: HandLayerOptions = {}, hands: HandView[] = handSource.hands()): HandPose3D[] {
  const cols = o.colors?.length ? o.colors : familyPalette;
  return hands.filter((h) => h.joints.length >= 63).map((h) => {
    const pl = o.place?.(h) ?? { origin: [0, 0, 0] as V3 }, s = pl.scale ?? 1, mx = (pl.mirror ?? true) ? -1 : 1;
    const j = h.joints, w0 = [j[0], j[1], j[2]];
    const joints: V3[] = Array.from({ length: 21 }, (_, i) => [pl.origin[0] + mx * (j[i * 3] - w0[0]) * s, pl.origin[1] - (j[i * 3 + 1] - w0[1]) * s, pl.origin[2] - (j[i * 3 + 2] - w0[2]) * s] as V3);
    return { slot: h.slot, side: h.side, color: cols[(h.slot - 1) % cols.length], joints, bones: HAND_BONES };
  });
}

/** What the drawing needs from the app's view: a point in the app's space → picture px (and a size factor, 1 = the usual size), or null when it cannot be seen. */
export type Project3D = (p: V3) => { x: number; y: number; scale?: number } | null;
export interface Ctx2DLike { beginPath(): void; moveTo(x: number, y: number): void; lineTo(x: number, y: number): void; stroke(): void; arc(x: number, y: number, r: number, a0: number, a1: number): void; fill(): void; lineWidth: number; strokeStyle: unknown; fillStyle: unknown; globalAlpha: number }
/** Draw the skeletons on a 2D canvas through the app's own projection (bones as lines, joints as dots; the fingertips are larger). Does nothing while the layer is off. */
export function drawHandLayer(g: Ctx2DLike, project: Project3D, o: HandLayerOptions & { /** line width at scale 1, px (default 2) */ line?: number } = {}, poses: HandPose3D[] = handPoses(o)): void {
  if (!handLayer.on()) return;
  const lw = o.line ?? 2, a = g.globalAlpha;
  for (const p of poses) {
    const q = p.joints.map(project); g.strokeStyle = p.color; g.fillStyle = p.color;
    for (const [i, k] of p.bones) { const A = q[i], B = q[k]; if (!A || !B) continue; g.lineWidth = lw * ((A.scale ?? 1) + (B.scale ?? 1)) / 2; g.beginPath(); g.moveTo(A.x, A.y); g.lineTo(B.x, B.y); g.stroke(); }
    q.forEach((P, i) => { if (!P) return; g.beginPath(); g.arc(P.x, P.y, (i % 4 === 0 && i > 0 ? 2.2 : 1.4) * lw * (P.scale ?? 1), 0, Math.PI * 2); g.fill(); });
  }
  g.globalAlpha = a;
}

// ---- the kept on/off setting -------------------------------------------------------------------------------------------------
const KEY = "nodebase.view3d.hands"; const subs = new Set<() => void>();
let isOn = (() => { try { return typeof window !== "undefined" && window.localStorage.getItem(KEY) === "1"; } catch { return false; } })();
export const handLayer = {
  /** Is the virtual hand layer on? (kept across restarts; off by default) */ on: (): boolean => isOn,
  setOn(v: boolean): void { if (v === isOn) return; isOn = v; try { window.localStorage.setItem(KEY, v ? "1" : "0"); } catch { /* ignore */ } subs.forEach((f) => f()); notifyCommands(); },
  toggle(): void { handLayer.setOn(!isOn); },
  /** Call `f` when it is switched (a view draws again). Returns the unsubscribe. */ subscribe(f: () => void): () => void { subs.add(f); return () => { subs.delete(f); }; },
};
/** The one command for the layer ("View ▸ Virtual hands", with a check mark); an app calls it once. Returns the remover. */
export function registerHandLayerCommand(): () => void {
  return registerCommand({ id: "view.hands", menu: "View", group: 3, ja: "仮想の手を 3D 表示に出す", en: "Show virtual hands in the 3D view", checked: () => handLayer.on(), run: () => handLayer.toggle() });
}
