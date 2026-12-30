import type { PanelApi, PanelDef } from "../../core/src";
import { PARAM_INFO } from "./provenance";
import { attachViewport2D, type View2D } from "../../ui-model/src/view3d";

// Observe panel: the herd in the unit world as dots coloured by mood; drag on it to move the viewer. The drawing area is a fixed square inside the panel, so nothing moves when values change.
export const VIEWER_IDS = { x: "herd.vx", y: "herd.vy", brain: "herd.brain" } as const;
const get = (api: PanelApi, node: string, port: string): Float32Array => (api.getOutput(node, port) as Float32Array | undefined) ?? new Float32Array(0);

/** Square plot area centred in a w x h panel (fixed rule: depends on the panel size only). */
export function plotRect(w: number, h: number, pad = 12): { x: number; y: number; s: number } { const s = Math.max(40, Math.min(w, h - 28) - pad * 2); return { x: Math.round((w - s) / 2), y: pad, s }; }
/** Pixel -> world (0..1, y up) and back. */
export const toWorld = (px: number, py: number, r: { x: number; y: number; s: number }): [number, number] => [Math.max(0, Math.min(1, (px - r.x) / r.s)), Math.max(0, Math.min(1, 1 - (py - r.y) / r.s))];
export const toPixel = (wx: number, wy: number, r: { x: number; y: number; s: number }): [number, number] => [r.x + wx * r.s, r.y + (1 - wy) * r.s];
/** Mood 0..1 -> colour: calm = blue, startled = orange (placeholder look, no data meaning). */
export const moodColor = (m: number): string => `hsl(${Math.round(210 - 190 * Math.max(0, Math.min(1, m)))},75%,${Math.round(58 - 8 * m)}%)`;
/** Fixed one-line summary of how many numbers have which source state. */
export function provenanceSummary(): string { const c = { s: 0, r: 0, u: 0 }; for (const p of PARAM_INFO) { if (p.status === "single-source") c.s++; else if (p.status === "range-only") c.r++; else c.u++; } return `出典なし ${c.u} · 範囲のみ ${c.r} · 単一出典(未検証) ${c.s}`; }

interface Cv { width: number; height: number; style: Record<string, string>; getContext(k: string): Ctx | null; addEventListener(t: string, f: (e: never) => void): void; getBoundingClientRect(): { left: number; top: number; width: number; height: number } }
interface Ctx { save(): void; restore(): void; translate(x: number, y: number): void; scale(x: number, y: number): void; setTransform(...a: number[]): void; clearRect(...a: number[]): void; fillRect(...a: number[]): void; strokeRect(...a: number[]): void; beginPath(): void; arc(...a: number[]): void; fill(): void; stroke(): void; fillText(t: string, x: number, y: number): void; fillStyle: string; strokeStyle: string; font: string; lineWidth: number }
interface Host { ownerDocument: { createElement(t: string): unknown }; appendChild(c: unknown): void; getBoundingClientRect(): { width: number; height: number } }

export const herdViewPanel: PanelDef = {
  id: "herd.view", title: "Herd", icon: "∴", slot: "own", minSize: { w: 240, h: 200 }, maxInstances: 1,
  mount(container, api) {
    const host = container as unknown as Host, cv = host.ownerDocument.createElement("canvas") as Cv; cv.style.display = "block"; host.appendChild(cv);
    let drag = false, view: View2D = { x: 0, y: 0, zoom: 1 };
    const rect = () => { const r = host.getBoundingClientRect(); return { w: Math.max(100, Math.floor(r.width)), h: Math.max(100, Math.floor(r.height)) }; };
    // Zoom / pan like Blender's 2D editors (wheel, middle / right / Shift+left drag, Home = Fit); the plain left button still moves the viewer.
    const vp = attachViewport2D(cv as never, { get: () => view, set: (n) => { view = n; }, size: rect, home: () => ({ x: 0, y: 0, zoom: 1 }), minZoom: 0.5, maxZoom: 40, leftButton: "select" });
    const setViewer = (e: { clientX: number; clientY: number }) => { const b = cv.getBoundingClientRect(), { w, h } = rect(), [wx, wy] = toWorld((e.clientX - b.left - view.x) / view.zoom, (e.clientY - b.top - view.y) / view.zoom, plotRect(w, h)); api.send({ type: "setParam", node: VIEWER_IDS.x, key: "value", value: wx }); api.send({ type: "setParam", node: VIEWER_IDS.y, key: "value", value: wy }); };
    cv.addEventListener("pointerdown", ((e: { clientX: number; clientY: number }) => { drag = true; setViewer(e); }) as never);
    cv.addEventListener("pointermove", ((e: { clientX: number; clientY: number }) => { if (drag) setViewer(e); }) as never);
    cv.addEventListener("pointerup", (() => { drag = false; }) as never);
    function draw() {
      const { w, h } = rect(); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; cv.style.width = `${w}px`; cv.style.height = `${h}px`; }
      const g = cv.getContext("2d"); if (!g) return; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); g.save(); g.translate(view.x, view.y); g.scale(view.zoom, view.zoom);
      const r = plotRect(w, h); g.strokeStyle = "#667"; g.lineWidth = 1; g.strokeRect(r.x, r.y, r.s, r.s);
      const x = get(api, VIEWER_IDS.brain, "posX"), y = get(api, VIEWER_IDS.brain, "posY"), m = get(api, VIEWER_IDS.brain, "mood");
      for (let i = 0; i < x.length; i++) { const [px, py] = toPixel(x[i], y[i], r); g.fillStyle = moodColor(m[i] ?? 0); g.beginPath(); g.arc(px, py, 3, 0, Math.PI * 2); g.fill(); }
      const vx = (api.getOutput(VIEWER_IDS.x, "out") as number | undefined) ?? 0.5, vy = (api.getOutput(VIEWER_IDS.y, "out") as number | undefined) ?? 0.5, [qx, qy] = toPixel(vx, vy, r);
      g.strokeStyle = "#fff"; g.lineWidth = 2; g.beginPath(); g.arc(qx, qy, 7, 0, Math.PI * 2); g.stroke();
      g.restore(); g.fillStyle = "#888"; g.font = "11px sans-serif"; g.fillText(`${x.length}  ·  ${provenanceSummary()}`, 8, h - 8);
    }
    const off = api.on((e) => { if (e.type === "tick") draw(); }, { tick: true });
    draw();
    return () => { off(); vp.dispose(); };
  },
};
