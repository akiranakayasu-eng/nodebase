// Standard operation of every 3D / plan view (Akira 12/19: "3D views can all be rotated and moved; this is common spec").
// Drag = orbit, wheel / pinch = zoom, Shift-drag / middle / right button / two fingers = pan, double-click = back to Home.
// An app may choose scheme "blender" instead: Blender's 3D Viewport navigation (middle button, trackpad, numpad views, ortho).
// Pure maths plus one DOM-agnostic controller, so a canvas, an SVG or a three.js view all behave the same.

export interface OrbitState { yawDeg: number; pitchDeg: number; distance: number; target: [number, number, number];
  /** Orthographic projection (Blender scheme: numpad 5, or set by the numpad front/side/top views). Absent = perspective. */
  ortho?: boolean }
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

export interface PointerLike { pointerId: number; clientX: number; clientY: number; shiftKey?: boolean; ctrlKey?: boolean; altKey?: boolean; metaKey?: boolean; button?: number; deltaX?: number; deltaY?: number; deltaMode?: number; code?: string; key?: string; preventDefault?(): void }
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
  /** "standard" (default): drag = orbit, wheel = zoom, Shift-drag / middle / right = pan.
   *  "blender": Blender 3D Viewport navigation (see BLENDER_NAV). The element must be focusable (tabIndex) for the keys. */
  scheme?: "standard" | "blender";
  /** Blender scheme: the view directions of numpad 1 / 3 / 7 (Ctrl = opposite side). Default: DEFAULT_VIEWS. */
  views?: Partial<Record<ViewName, { yawDeg: number; pitchDeg: number }>>;
  /** Called after the camera changed (drag, wheel, key, Home), so the app can redraw. */
  onChange?(): void;
}
export type ViewName = "front" | "back" | "right" | "left" | "top" | "bottom";
export const DEFAULT_VIEWS: Record<ViewName, { yawDeg: number; pitchDeg: number }> = {
  front: { yawDeg: 0, pitchDeg: 0 }, back: { yawDeg: 180, pitchDeg: 0 }, right: { yawDeg: 90, pitchDeg: 0 }, left: { yawDeg: -90, pitchDeg: 0 },
  top: { yawDeg: 0, pitchDeg: PITCH_LIMIT }, bottom: { yawDeg: 0, pitchDeg: -PITCH_LIMIT },
};
/** The Blender scheme in words (help texts). Digits 1/3/7/5 on the main row act like the numpad (Blender "Emulate Numpad"), since laptops have none. */
export const BLENDER_NAV = {
  ja: "中ボタンドラッグ＝回転、Shift＋中＝移動、Ctrl＋中＝ズーム、ホイール＝ズーム。トラックパッド: 2 本指＝回転、Shift＋2 本指＝移動、ピンチ＝ズーム。Alt＋左ドラッグ（3 ボタン再現）と左ドラッグも回転。テンキー 1/3/7＝前/右/上（Ctrl で反対側）、5＝透視/平行、2/4/6/8＝15° 回す、Home・テンキー .＝全体。数字キー 1/3/7/5 も同じ。ダブルクリック＝Home。",
  en: "Middle-drag = orbit, Shift+middle = pan, Ctrl+middle = zoom, wheel = zoom. Trackpad: two fingers = orbit, Shift+two fingers = pan, pinch = zoom. Alt+left-drag (emulate 3-button) and plain left-drag also orbit. Numpad 1/3/7 = front/right/top (Ctrl = opposite), 5 = perspective/ortho, 2/4/6/8 = turn 15°, Home / numpad . = frame all. Digits 1/3/7/5 do the same. Double-click = Home.",
};
/** A wheel event from a trackpad (two-finger scroll), not a mouse wheel: pixel mode with a sideways part, a fraction, or small steps. A guess: browsers do not say which device it was. */
export function isTrackpadWheel(e: PointerLike): boolean {
  const dx = e.deltaX ?? 0, dy = e.deltaY ?? 0;
  return (e.deltaMode ?? 0) === 0 && (dx !== 0 || !Number.isInteger(dy) || Math.abs(dy) < 40);
}
/** Turn the camera to a named view (Blender numpad). Keeps target and distance; like Blender's "Auto Perspective" it becomes orthographic. */
export function viewTo(o: OrbitState, name: ViewName, views: Partial<Record<ViewName, { yawDeg: number; pitchDeg: number }>> = {}): OrbitState {
  const v = views[name] ?? DEFAULT_VIEWS[name]; return { ...o, yawDeg: v.yawDeg, pitchDeg: clampN(v.pitchDeg, -PITCH_LIMIT, PITCH_LIMIT), ortho: true };
}
/** Ctrl+middle-drag: drag up = closer (Blender's zoom drag). */
export function dollyBy(o: OrbitState, dy: number, min = DIST_MIN, max = DIST_MAX): OrbitState { return zoomBy(o, dy * 4, min, max); }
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
  const pts = new Map<number, { x: number; y: number }>(); let sx = 0, sy = 0, mode: "orbit" | "pan" | "dolly" | "none" = "orbit", pinch = 0;
  const blender = o.scheme === "blender", changed = () => o.onChange?.();
  // Blender "Auto Perspective": a numpad view makes the view orthographic; orbiting away returns to perspective unless 5 set it.
  let autoOrtho = false;
  const orbit = (u: OrbitState, dx: number, dy: number): OrbitState => { const n = orbitBy(u, dx, dy); if (autoOrtho) { autoOrtho = false; delete n.ortho; } return n; };
  const on: Array<[string, (e: PointerLike) => void]> = [];
  const add = (t: string, f: (e: PointerLike) => void, opt?: unknown) => { el.addEventListener?.(t, f, opt); on.push([t, f]); };
  add("pointerdown", (e) => {
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); sx = e.clientX; sy = e.clientY;
    if (!blender) mode = e.shiftKey || e.button === 1 || e.button === 2 ? "pan" : "orbit";
    else if (e.button === 2) mode = "none"; // right button is Blender's context menu, not navigation
    else mode = e.shiftKey ? "pan" : e.ctrlKey ? "dolly" : "orbit"; // middle, Alt+left (emulate 3-button) and plain left alike
    try { el.setPointerCapture?.(e.pointerId); } catch { /* not capturable */ }
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); }
  });
  add("pointermove", (e) => {
    const p = pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (Math.hypot(e.clientX - sx, e.clientY - sy) > 3) moved = true; if (!dx && !dy) return;
    const u = has(); if (!u) return; const size = o.size();
    if (pts.size >= 2) { const [a, b] = [...pts.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); let n = u; if (pinch > 0 && d > 0) n = zoomBy(n, -Math.log(d / pinch) / 0.0015, dmin, dmax); pinch = d; user = panBy(n, dx / 2, dy / 2, size); }
    else if (mode === "none") return;
    else user = mode === "pan" ? panBy(u, dx, dy, size) : mode === "dolly" ? dollyBy(u, dy, dmin, dmax) : blender ? orbit(u, dx, dy) : orbitBy(u, dx, dy);
    changed();
  });
  const up = (e: PointerLike) => { pts.delete(e.pointerId); pinch = 0; try { el.releasePointerCapture?.(e.pointerId); } catch { /* released */ } };
  add("pointerup", up); add("pointercancel", up);
  add("wheel", (e) => {
    e.preventDefault?.(); const u = has(); if (!u) return;
    if (!blender || e.ctrlKey || e.metaKey) user = zoomBy(u, (e.deltaY ?? 0) * (blender && e.ctrlKey ? 4 : 1), dmin, dmax); // a pinch arrives as Ctrl+wheel
    else if (isTrackpadWheel(e)) user = e.shiftKey ? panBy(u, -(e.deltaX ?? 0), -(e.deltaY ?? 0), o.size()) : orbit(u, -(e.deltaX ?? 0), -(e.deltaY ?? 0));
    else user = zoomBy(u, e.deltaY ?? 0, dmin, dmax);
    changed();
  }, { passive: false });
  if (blender) add("keydown", (e) => {
    const c = e.code ?? "", num = (n: string) => c === `Numpad${n}` || c === `Digit${n}`, views = o.views ?? {};
    const turn = (dyaw: number, dpit: number) => { const u = has(); if (u) user = orbit(u, -dyaw / 0.4, dpit / 0.4); };
    const go = (name: ViewName) => { const u = has(); if (u) { user = viewTo(u, name, views); autoOrtho = true; } };
    if (num("1")) go(e.ctrlKey ? "back" : "front"); else if (num("3")) go(e.ctrlKey ? "left" : "right"); else if (num("7")) go(e.ctrlKey ? "bottom" : "top");
    else if (num("5")) { const u = has(); if (u) { user = { ...u, ortho: !u.ortho }; autoOrtho = false; } }
    else if (c === "Numpad4") turn(-15, 0); else if (c === "Numpad6") turn(15, 0); else if (c === "Numpad8") turn(0, -15); else if (c === "Numpad2") turn(0, 15);
    else if (c === "Home" || c === "NumpadDecimal") { user = null; autoOrtho = false; o.onHome?.(); }
    else return;
    e.preventDefault?.(); changed();
  });
  add("dblclick", (e) => { if (e.shiftKey && o.fullscreen) { o.fullscreen.toggle(); return; } user = null; autoOrtho = false; o.onHome?.(); changed(); });
  add("contextmenu", (e) => e.preventDefault?.());
  if (el.style) { el.style.touchAction = "none"; if (o.cursor !== false) el.style.cursor = "grab"; }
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
