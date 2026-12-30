// Standard operation of every 3D / plan view (Akira 12/19: "3D views can all be rotated and moved; this is common spec").
// Drag = orbit, wheel / pinch = zoom, Shift-drag / middle / right button / two fingers = pan, double-click = back to Home.
// Pure maths plus one DOM-agnostic controller, so a canvas, an SVG or a three.js view all behave the same.
import { VIEW_SURFACE } from "./viewport3d";

export interface OrbitState { yawDeg: number; pitchDeg: number; distance: number; target: [number, number, number] }
export const PITCH_LIMIT = 89, DIST_MIN = 0.5, DIST_MAX = 400;
const clampN = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** Rotate by a pointer movement in px (drag right = the scene turns right, drag down = the camera goes up; pitch may go below 0 to look up from under the floor). */
export function orbitBy(o: OrbitState, dx: number, dy: number): OrbitState { return { ...o, yawDeg: o.yawDeg - dx * 0.4, pitchDeg: clampN(o.pitchDeg + dy * 0.4, -PITCH_LIMIT, PITCH_LIMIT) }; }
/** Zoom by a wheel delta (positive = away). Multiplicative, so every step feels the same. */
export function zoomBy(o: OrbitState, delta: number, min = DIST_MIN, max = DIST_MAX): OrbitState { return { ...o, distance: clampN(o.distance * Math.exp(delta * 0.0015), min, max) }; }
/** Pan the target by a pointer movement in px: the scene follows the pointer in the picture plane. */
export function panBy(o: OrbitState, dx: number, dy: number, size: number): OrbitState {
  const yaw = (o.yawDeg * Math.PI) / 180, pit = (o.pitchDeg * Math.PI) / 180, k = o.distance / Math.max(1, size * 1.1);
  const right = [Math.cos(yaw), 0, -Math.sin(yaw)], up = [-Math.sin(pit) * Math.sin(yaw), Math.cos(pit), -Math.sin(pit) * Math.cos(yaw)];
  return { ...o, target: [0, 1, 2].map((i) => o.target[i] - right[i] * dx * k + up[i] * dy * k) as [number, number, number] };
}

export interface PointerLike { pointerId: number; clientX: number; clientY: number; shiftKey?: boolean; button?: number; deltaY?: number; preventDefault?(): void }
export interface ViewElement {
  addEventListener?(t: string, f: (e: PointerLike) => void, o?: unknown): void; removeEventListener?(t: string, f: (e: PointerLike) => void): void;
  setPointerCapture?(id: number): void; releasePointerCapture?(id: number): void; style?: Record<string, string>;
}
export interface View3DOptions {
  /** The automatic camera of the moment (what the user's camera starts from). null = nothing to control yet. */
  base(): OrbitState | null;
  /** Size of the picture in px (the smaller side), used for the pan speed. */
  size(): number;
  /** Double-click: the app returns to its Home framing (the controller has already dropped the user's camera). */
  onHome?(): void;
  distanceMin?: number; distanceMax?: number;
  /** Set cursor "grab" (default true). */
  cursor?: boolean;
  /** The view's full screen control (`attachFullscreen` on its container). Shift + double-click toggles it (a plain double-click stays Home). */
  fullscreen?: { toggle(): void };
}
export interface View3DControl {
  /** The user's camera, or null while the app's own camera applies. */
  user(): OrbitState | null;
  /** Drop the user's camera (a view button does this). */
  reset(): void;
  /** True once after a drag that moved more than 3 px: lets a click handler ignore the click that ends a drag. */
  consumeMoved(): boolean;
  dispose(): void;
}

/** Attach the standard 3D-view operation to an element. Works with mouse, pen and touch (pinch zoom, two-finger pan). */
export function attachView3D(el: ViewElement, o: View3DOptions): View3DControl {
  let user: OrbitState | null = null, moved = false;
  const dmin = o.distanceMin ?? DIST_MIN, dmax = o.distanceMax ?? DIST_MAX;
  const has = (): OrbitState | null => { if (!user) { const b = o.base(); if (b) user = { ...b, target: [...b.target] as [number, number, number] }; } return user; };
  const pts = new Map<number, { x: number; y: number }>(); let sx = 0, sy = 0, mode: "orbit" | "pan" = "orbit", pinch = 0;
  const on: Array<[string, (e: PointerLike) => void]> = [];
  const add = (t: string, f: (e: PointerLike) => void, opt?: unknown) => { el.addEventListener?.(t, f, opt); on.push([t, f]); };
  add("pointerdown", (e) => {
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); sx = e.clientX; sy = e.clientY; mode = e.shiftKey || e.button === 1 || e.button === 2 ? "pan" : "orbit";
    try { el.setPointerCapture?.(e.pointerId); } catch { /* not capturable */ }
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); }
  });
  add("pointermove", (e) => {
    const p = pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (Math.hypot(e.clientX - sx, e.clientY - sy) > 3) moved = true; if (!dx && !dy) return;
    const u = has(); if (!u) return; const size = o.size();
    if (pts.size >= 2) { const [a, b] = [...pts.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); let n = u; if (pinch > 0 && d > 0) n = zoomBy(n, -Math.log(d / pinch) / 0.0015, dmin, dmax); pinch = d; user = panBy(n, dx / 2, dy / 2, size); }
    else user = mode === "pan" ? panBy(u, dx, dy, size) : orbitBy(u, dx, dy);
  });
  const up = (e: PointerLike) => { pts.delete(e.pointerId); pinch = 0; try { el.releasePointerCapture?.(e.pointerId); } catch { /* released */ } };
  add("pointerup", up); add("pointercancel", up);
  add("wheel", (e) => { e.preventDefault?.(); const u = has(); if (u) user = zoomBy(u, e.deltaY ?? 0, dmin, dmax); }, { passive: false });
  add("dblclick", (e) => { if (e.shiftKey && o.fullscreen) { o.fullscreen.toggle(); return; } user = null; o.onHome?.(); });
  add("contextmenu", (e) => e.preventDefault?.());
  if (el.style) { el.style.touchAction = "none"; if (o.cursor !== false) el.style.cursor = "grab"; if (!el.style.background) el.style.background = VIEW_SURFACE; }
  return { user: () => user, reset: () => { user = null; }, consumeMoved: () => { const m = moved; moved = false; return m; }, dispose: () => { for (const [t, f] of on) el.removeEventListener?.(t, f); } };
}

// ---- 2D (a plan or side view on its own): the same operation without the rotation --------------------------------
export interface View2D { x: number; y: number; zoom: number }
export interface View2DOptions { get(): View2D; set(v: View2D): void; home?(): View2D; minZoom?: number; maxZoom?: number }
/** Wheel = zoom around the cursor, drag / middle / right button = pan, double-click = Home. `rect()` gives the element's screen box. */
export function attachView2D(el: ViewElement & { getBoundingClientRect?(): { left: number; top: number } }, o: View2DOptions): { dispose(): void; consumeMoved(): boolean } {
  const lo = o.minZoom ?? 0.1, hi = o.maxZoom ?? 20; let moved = false, last: { x: number; y: number } | null = null, sx = 0, sy = 0;
  const on: Array<[string, (e: PointerLike) => void]> = []; const add = (t: string, f: (e: PointerLike) => void, opt?: unknown) => { el.addEventListener?.(t, f, opt); on.push([t, f]); };
  add("pointerdown", (e) => { last = { x: e.clientX, y: e.clientY }; sx = e.clientX; sy = e.clientY; try { el.setPointerCapture?.(e.pointerId); } catch { /* */ } });
  add("pointermove", (e) => { if (!last) return; const dx = e.clientX - last.x, dy = e.clientY - last.y; last = { x: e.clientX, y: e.clientY }; if (Math.hypot(e.clientX - sx, e.clientY - sy) > 3) moved = true; if (dx || dy) { const v = o.get(); o.set({ ...v, x: v.x + dx, y: v.y + dy }); } });
  const up = (e: PointerLike) => { last = null; try { el.releasePointerCapture?.(e.pointerId); } catch { /* */ } };
  add("pointerup", up); add("pointercancel", up);
  add("wheel", (e) => {
    e.preventDefault?.(); const v = o.get(), r = el.getBoundingClientRect?.() ?? { left: 0, top: 0 }, px = e.clientX - r.left, py = e.clientY - r.top;
    const zoom = Math.min(hi, Math.max(lo, v.zoom * Math.exp(-(e.deltaY ?? 0) * 0.0015))), k = zoom / v.zoom; o.set({ zoom, x: px - (px - v.x) * k, y: py - (py - v.y) * k });
  }, { passive: false });
  add("dblclick", () => { if (o.home) o.set(o.home()); });
  add("contextmenu", (e) => e.preventDefault?.());
  if (el.style) { el.style.touchAction = "none"; el.style.cursor = "grab"; }
  return { consumeMoved: () => { const m = moved; moved = false; return m; }, dispose: () => { for (const [t, f] of on) el.removeEventListener?.(t, f); } };
}

/**
 * Viewport sync for any 3D/canvas view (Akira 12/19: "stretching the panel's height stretches the picture").
 * Call every frame with the host's CSS size: it says when the drawing buffer and the camera aspect must be refreshed.
 * It compares BOTH width and height (and the pixel ratio); an app that compared only the width kept a stale aspect when only the height changed.
 */
export function createViewportSync(): (w: number, h: number, dpr?: number) => { changed: boolean; aspect: number } {
  let pw = -1, ph = -1, pd = -1;
  return (w, h, dpr = 1) => {
    const W = Math.max(1, Math.round(w)), H = Math.max(1, Math.round(h)), changed = W !== pw || H !== ph || dpr !== pd;
    pw = W; ph = H; pd = dpr;
    return { changed, aspect: W / H };
  };
}
