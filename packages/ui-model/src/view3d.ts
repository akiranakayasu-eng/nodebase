// Standard operation of every 3D / plan view (Akira 12/19: "3D views can all be rotated and moved; this is common spec").
// Drag = orbit, wheel / pinch = zoom, Shift-drag / middle / right button / two fingers = pan, double-click = back to Home.
// Pure maths plus one DOM-agnostic controller, so a canvas, an SVG or a three.js view all behave the same.
import { VIEW_SURFACE, clickAxis as clickAxisView, lerpView, AXIS_VIEWS, type AxisView, type SelectionBounds, type ViewState, type Viewport3DControl } from "./viewport3d";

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
  /** The camera now shown: the user's, else the app's own (null while the app has none). */
  state(): OrbitState | null;
  /** Make this the user's camera (the navigation gizmo and its handles do this). */
  set(o: OrbitState): void;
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
  return { user: () => user, state: () => has(), set: (o) => { user = { ...o, target: [...o.target] as [number, number, number] }; }, reset: () => { user = null; }, consumeMoved: () => { const m = moved; moved = false; return m; }, dispose: () => { for (const [t, f] of on) el.removeEventListener?.(t, f); } };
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

// ---- 2D picture views the Blender way (Akira 12/30: "every 2D view, like Pose View, zooms and pans like Blender") -------------------------
// `attachViewport2D` is the one controller for every hand-drawn 2D view (a plan, a side view, a pose picture, a chart drawn on a canvas / SVG).
// The view state is the same `{ x, y, zoom }` as attachView2D: screen = world * zoom + (x, y). Controls (Blender's 2D editors):
// wheel zooms about the cursor; Ctrl + wheel pans sideways, Shift + wheel pans up / down; middle or right button drags the picture (Shift + left too, and
// the plain left button unless `leftButton: "select"`); trackpad: two fingers pan, pinch (Ctrl) zooms; touch: two fingers pan and pinch. Keys, while the pointer is over
// the view: Home or "." = Fit the whole picture (`bounds`), + / − zoom. Double-click = Fit. Pure maths below; the controller is DOM-agnostic.
export interface Bounds2D { x0: number; y0: number; x1: number; y1: number }
const clampZoom = (z: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, z));
/** Zoom by `factor` (> 1 = closer) keeping the world point under (px, py) — the cursor, or the view centre — where it is. */
export function zoomView2D(v: View2D, factor: number, px: number, py: number, lo = 0.02, hi = 200): View2D {
  const zoom = clampZoom(v.zoom * factor, lo, hi), k = zoom / v.zoom; return { zoom, x: px - (px - v.x) * k, y: py - (py - v.y) * k };
}
export const panView2D = (v: View2D, dx: number, dy: number): View2D => ({ ...v, x: v.x + dx, y: v.y + dy });
/** Fit: the whole of `b` (world units) in a w × h picture, centred, with a margin (fraction of the size). A box with no size gives a 1:1 view of its point. */
export function fitView2D(b: Bounds2D, w: number, h: number, margin = 0.06, lo = 0.02, hi = 200): View2D {
  const bw = Math.max(b.x1 - b.x0, 1e-9), bh = Math.max(b.y1 - b.y0, 1e-9), zoom = clampZoom(Math.min((w * (1 - 2 * margin)) / bw, (h * (1 - 2 * margin)) / bh), lo, hi);
  return { zoom, x: w / 2 - ((b.x0 + b.x1) / 2) * zoom, y: h / 2 - ((b.y0 + b.y1) / 2) * zoom };
}
export interface Viewport2DOptions {
  get(): View2D; set(v: View2D): void;
  /** The picture's size in px (the element's client size). */
  size(): { w: number; h: number };
  /** The whole picture in world units: Fit (Home, ".", the Fit button, double-click) frames it. Without it Fit uses `home`. */
  bounds?(): Bounds2D | null;
  home?(): View2D;
  minZoom?: number; maxZoom?: number; fitMargin?: number;
  /** What the plain left button does: "pan" (default) drags the picture; "select" leaves it to the app (the picture then moves with the middle / right button, Shift + left, wheel, trackpad). */
  leftButton?: "pan" | "select";
  /** Where keys are heard (default: the window). */
  keys?: { addEventListener(t: string, f: (e: any) => void, o?: unknown): void; removeEventListener(t: string, f: (e: any) => void, o?: unknown): void };
}
export interface Viewport2DControl { fit(): void; zoom(factor: number): void; pan(dx: number, dy: number): void; consumeMoved(): boolean; dispose(): void }
export function attachViewport2D(el: ViewElement & { getBoundingClientRect?(): { left: number; top: number } }, o: Viewport2DOptions): Viewport2DControl {
  const lo = o.minZoom ?? 0.02, hi = o.maxZoom ?? 200, sel = o.leftButton === "select";
  let moved = false, over = false, sx = 0, sy = 0, mode: "pan" | "zoom" = "pan";
  const set = (v: View2D) => o.set(v);
  const fit = () => { const { w, h } = o.size(), b = o.bounds?.() ?? null; if (b) set(fitView2D(b, w, h, o.fitMargin ?? 0.06, lo, hi)); else if (o.home) set(o.home()); };
  const centre = () => { const { w, h } = o.size(); return [w / 2, h / 2] as const; };
  const pts = new Map<number, { x: number; y: number; button: number }>(); let pinch = 0;
  const off: Array<() => void> = [];
  const add = (target: any, t: string, f: (e: any) => void, opt?: unknown) => { target.addEventListener?.(t, f, opt); off.push(() => target.removeEventListener?.(t, f)); };
  const local = (e: any) => { const r = el.getBoundingClientRect?.() ?? { left: 0, top: 0 }; return [e.clientX - r.left, e.clientY - r.top] as const; };
  add(el, "pointerenter", () => { over = true; }); add(el, "pointerleave", () => { over = false; });
  add(el, "pointerdown", (e) => {
    const touch = (e.pointerType ?? "mouse") !== "mouse";
    if (sel && e.button === 0 && !touch && !e.shiftKey) return;           // the app selects with it
    if (e.button !== 0 && e.button !== 1 && e.button !== 2) return;
    over = true; pts.set(e.pointerId, { x: e.clientX, y: e.clientY, button: e.button }); sx = e.clientX; sy = e.clientY; mode = e.ctrlKey && e.button === 1 ? "zoom" : "pan";
    if (e.button !== 0) e.preventDefault?.();
    try { el.setPointerCapture?.(e.pointerId); } catch { /* not capturable */ }
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); }
  });
  add(el, "pointermove", (e) => {
    const p = pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (Math.hypot(e.clientX - sx, e.clientY - sy) > 3) moved = true; if (!dx && !dy) return;
    if (pts.size >= 2) { const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y), [cx, cy] = local({ clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 }); let v = o.get(); if (pinch > 0 && d > 0) v = zoomView2D(v, d / pinch, cx, cy, lo, hi); pinch = d; set(panView2D(v, dx / 2, dy / 2)); return; }
    if (mode === "zoom") { const [cx, cy] = centre(); set(zoomView2D(o.get(), Math.exp(-dy * 0.008), cx, cy, lo, hi)); return; }
    set(panView2D(o.get(), dx, dy));
  });
  const up = (e: any) => { pts.delete(e.pointerId); pinch = 0; try { el.releasePointerCapture?.(e.pointerId); } catch { /* released */ } };
  add(el, "pointerup", up); add(el, "pointercancel", up);
  add(el, "wheel", (e) => {
    e.preventDefault?.(); const [px, py] = local(e), v = o.get();
    const trackpad = !e.deltaMode && (((e.deltaX ?? 0) !== 0 && !e.shiftKey) || (!!e.wheelDeltaY && e.wheelDeltaY === -3 * e.deltaY));
    if (trackpad) { if (e.ctrlKey || e.metaKey) set(zoomView2D(v, Math.exp(-e.deltaY * 0.01), px, py, lo, hi)); else set(panView2D(v, -e.deltaX, -e.deltaY)); return; }
    const d = e.deltaY || e.deltaX; // Chromium turns Shift + wheel into deltaX
    if (e.shiftKey) set(panView2D(v, 0, -d * 0.5)); else if (e.ctrlKey && Math.abs(d) >= 50) set(panView2D(v, -d * 0.5, 0)); else set(zoomView2D(v, Math.exp(-d * (e.ctrlKey ? 0.01 : 0.0015)), px, py, lo, hi));
  }, { passive: false });
  if (!sel) add(el, "dblclick", () => fit());
  add(el, "contextmenu", (e) => e.preventDefault?.()); add(el, "auxclick", (e) => e.preventDefault?.());
  const keys = o.keys ?? (typeof window !== "undefined" ? window : undefined);
  const typing = (t: any) => !!t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName ?? ""));
  if (keys) add(keys, "keydown", (e) => {
    if (!over || e.defaultPrevented || typing(e.target) || e.metaKey || e.altKey) return;
    const [cx, cy] = centre();
    if (e.code === "Home" || e.code === "NumpadDecimal" || e.code === "Period") { fit(); } else if (!e.ctrlKey && (e.code === "NumpadAdd" || e.key === "+" || e.key === "=")) set(zoomView2D(o.get(), 1.2, cx, cy, lo, hi));
    else if (!e.ctrlKey && (e.code === "NumpadSubtract" || e.key === "-")) set(zoomView2D(o.get(), 1 / 1.2, cx, cy, lo, hi)); else return;
    e.preventDefault?.(); e.stopPropagation?.();
  }, true);
  if (el.style) { el.style.touchAction = "none"; el.style.cursor = sel ? "default" : "grab"; }
  return { fit, zoom: (f) => { const [cx, cy] = centre(); set(zoomView2D(o.get(), f, cx, cy, lo, hi)); }, pan: (dx, dy) => set(panView2D(o.get(), dx, dy)),
    consumeMoved: () => { const m = moved; moved = false; return m; }, dispose: () => { for (const f of off) f(); } };
}

// ---- the navigation gizmo for a view that keeps the "user camera ?? app camera" model (attachView3D) -------------------------------------
export interface GizmoControlOptions {
  /** Called after every change made through the gizmo (redraw the view and the gizmo). */
  onChange(): void;
  /** The picture's smaller side in px (pan speed, as attachView3D). */
  size(): number;
  /** The whole scene as a sphere: Fit frames it (direction kept). Without it Fit = back to the app's own camera. */
  bounds?(): SelectionBounds | null;
  easeMs?: number; raf?: (f: (nowMs: number) => void) => unknown;
  distanceMin?: number; distanceMax?: number;
}
/** What `domViewGizmo` needs, on top of an `attachView3D` control: axis balls (a second click = the opposite side), zoom / pan handles, Fit. No projection switch: those views draw in perspective only. */
export function gizmoControlFor(ctl: View3DControl, o: GizmoControlOptions): Omit<Viewport3DControl, "toggleOrtho"> & { toggleOrtho?: undefined } {
  const dmin = o.distanceMin ?? DIST_MIN, dmax = o.distanceMax ?? DIST_MAX;
  const toView = (c: OrbitState): ViewState => ({ yawDeg: c.yawDeg, pitchDeg: c.pitchDeg, distance: c.distance, target: [...c.target] as [number, number, number], ortho: false });
  const cur = (): OrbitState => ctl.state() ?? { yawDeg: 0, pitchDeg: 0, distance: 5, target: [0, 0, 0] };
  const put = (v: ViewState) => { ctl.set({ yawDeg: v.yawDeg, pitchDeg: v.pitchDeg, distance: v.distance, target: v.target }); o.onChange(); };
  let glide = 0;
  const goto = (n: ViewState) => {
    const ms = o.easeMs ?? 220, raf = o.raf ?? (typeof requestAnimationFrame === "function" ? (f: (t: number) => void) => requestAnimationFrame(f) : null);
    let reduced = false; try { reduced = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { /* no media */ }
    glide++; if (!(ms > 0) || !raf || reduced) { put(n); return; }
    const id = glide, a = toView(cur()); let t0 = -1;
    const step = (now: number) => { if (id !== glide) return; if (t0 < 0) t0 = now; const t = Math.min(1, (now - t0) / ms); put(lerpView(a, n, t * t * (3 - 2 * t))); if (t < 1) raf(step); };
    raf(step);
  };
  const fit = () => { const b = o.bounds?.() ?? null; if (b) goto({ ...toView(cur()), target: [...b.center] as [number, number, number], distance: Math.min(dmax, Math.max(dmin, b.radius * 2.42)) }); else { glide++; ctl.reset(); o.onChange(); } };
  return {
    state: () => toView(cur()), fovDeg: 35, perspectiveOnly: false, set: (s) => put(s), dispose() { glide++; },
    axis: (a: AxisView) => goto({ ...toView(cur()), yawDeg: AXIS_VIEWS[a].yawDeg, pitchDeg: AXIS_VIEWS[a].pitchDeg }), clickAxis: (a: AxisView) => goto(clickAxisView(toView(cur()), a)),
    home: () => { glide++; ctl.reset(); o.onChange(); }, fit, orbit: (dx, dy) => { glide++; put(toView(orbitBy(cur(), dx, dy))); },
    frameSelected: () => false, orbitSelection: () => false,
    zoom: (f) => { glide++; put(toView(zoomBy(cur(), Math.log(f) / 0.0015, dmin, dmax))); }, pan: (dx, dy) => { glide++; put(toView(panBy(cur(), dx, dy, o.size()))); },
  };
}

// ---- mounting the gizmo from a package that does not import the DOM kit ----------------------------------------------------------------
// `@nodebase/ui` registers its `domViewGizmo` here when it is loaded (every app loads it); a view in an app package then calls `mountViewGizmo`. Without ui (tests) nothing is mounted.
type GizmoFactory = (ctl: never, opt: { fit?: boolean; corner?: boolean; handles?: boolean }) => { el: { style: Record<string, string>; remove?(): void }; update(): void; dispose(): void };
let gizmoFactory: GizmoFactory | null = null;
export function registerViewGizmo(f: GizmoFactory): void { gizmoFactory = f; }
/** Put the navigation gizmo (axis balls, zoom / pan handles, Fit) in the top right of `host` (a positioned element). `right` is where it stops (e.g. left of a button already there). `update()` redraws it after the camera changed. */
export function mountViewGizmo(host: { appendChild(c: unknown): void }, ctl: unknown, opt: { right?: string; top?: string } = {}): { update(): void; dispose(): void } {
  const g = gizmoFactory?.(ctl as never, { fit: true, corner: true }); if (!g) return { update() {}, dispose() {} };
  if (opt.right) g.el.style.right = `calc(${opt.right} + var(--nb-sidebar-w, 0rem))`; if (opt.top) g.el.style.top = opt.top; host.appendChild(g.el);
  return { update: () => g.update(), dispose: () => { g.dispose(); g.el.remove?.(); } };
}
