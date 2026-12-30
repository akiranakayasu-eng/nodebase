// Blender-like operation of a 3D viewport. Opt-in: a view calls attachViewport3D instead of attachView3D. Pure maths plus one DOM-agnostic controller.
// Middle drag (or Alt + left drag, or left drag) orbits, Shift pans, Ctrl zooms; trackpad scroll orbits (Shift pans, Ctrl / pinch zooms); the mouse wheel zooms.
// Keys act on the view under the pointer: 1 / 3 / 7 front / right / top (Ctrl = opposite side), 9 opposite, 4 6 8 2 turn 15° (Ctrl = pan),
// 5 orthographic / perspective, + - zoom, Home back to the home framing, "." frames the selection (View Selected; home framing when nothing is
// selected). With orbitSelection on, turning the view first makes the selection its centre (Blender's "Orbit Around Selection").

export interface ViewState {
  yawDeg: number; pitchDeg: number; distance: number; target: [number, number, number];
  ortho: boolean;
  /** Orthographic only because an axis view was chosen: orbiting goes back to perspective. */
  auto?: boolean;
}
export type AxisView = "front" | "back" | "right" | "left" | "top" | "bottom";
export const AXIS_VIEWS: Record<AxisView, { yawDeg: number; pitchDeg: number; en: string; ja: string }> = {
  front: { yawDeg: 0, pitchDeg: 0, en: "Front", ja: "正面" }, back: { yawDeg: 180, pitchDeg: 0, en: "Back", ja: "背面" },
  right: { yawDeg: 90, pitchDeg: 0, en: "Right", ja: "右" }, left: { yawDeg: -90, pitchDeg: 0, en: "Left", ja: "左" },
  top: { yawDeg: 0, pitchDeg: 90, en: "Top", ja: "上" }, bottom: { yawDeg: 0, pitchDeg: -90, en: "Bottom", ja: "下" },
};
const D2R = Math.PI / 180, STEP = 15;
const wrap = (a: number) => { const r = ((((a + 180) % 360) + 360) % 360) - 180; return r === -180 ? 180 : r; };
const near = (a: number, b: number) => Math.abs(wrap(a - b)) < 0.01;

/** The camera of a state: where it is, its up vector, and half the visible height at the target (the same for both projections). */
export function viewCamera(s: ViewState, fovDeg: number) {
  const y = s.yawDeg * D2R, p = s.pitchDeg * D2R, d = s.distance, t = s.target;
  const back = [Math.cos(p) * Math.sin(y), Math.sin(p), Math.cos(p) * Math.cos(y)];
  const up: [number, number, number] = [-Math.sin(p) * Math.sin(y), Math.cos(p), -Math.sin(p) * Math.cos(y)];
  const right: [number, number, number] = [Math.cos(y), 0, -Math.sin(y)];
  return { position: [t[0] + d * back[0], t[1] + d * back[1], t[2] + d * back[2]] as [number, number, number], back: back as [number, number, number], up, right, target: t, halfHeight: d * Math.tan((fovDeg * D2R) / 2) };
}
/** Where a world point falls in a w x h picture of this view (pixels from the top left), for views drawn by hand (Canvas 2D / SVG) that follow the same camera as the standard viewport.
 *  `depth` is the distance in front of the camera along the view direction (bigger = farther). Null for a point at or behind the camera in perspective. Both projections show the same height at the target. */
export function projectView(s: ViewState, fovDeg: number, w: number, h: number, p: readonly [number, number, number]): { x: number; y: number; depth: number } | null {
  const c = viewCamera(s, fovDeg), vx = p[0] - c.position[0], vy = p[1] - c.position[1], vz = p[2] - c.position[2];
  const depth = -(vx * c.back[0] + vy * c.back[1] + vz * c.back[2]);
  const rx = vx * c.right[0] + vy * c.right[1] + vz * c.right[2], uy = vx * c.up[0] + vy * c.up[1] + vz * c.up[2];
  const half = s.ortho ? c.halfHeight : depth * Math.tan((fovDeg * D2R) / 2);
  if (!(half > 1e-9) || (!s.ortho && depth <= 1e-6)) return null;
  const aspect = h > 0 ? w / h : 1;
  return { x: (rx / (half * aspect) + 1) * 0.5 * w, y: (1 - uy / half) * 0.5 * h, depth };
}
export function axisNameOf(s: ViewState): AxisView | null {
  for (const [k, v] of Object.entries(AXIS_VIEWS)) if (near(s.pitchDeg, v.pitchDeg) && near(s.yawDeg, v.yawDeg)) return k as AxisView;
  return null;
}
export function viewTitle(s: ViewState, lang: "en" | "ja" = "en"): string {
  const a = axisNameOf(s), name = a ? AXIS_VIEWS[a][lang] : lang === "ja" ? "ユーザー" : "User";
  return `${name} ${lang === "ja" ? (s.ortho ? "平行投影" : "透視投影") : s.ortho ? "Orthographic" : "Perspective"}`;
}
/** Turntable orbit by a pointer movement in px; goes over the poles (upside down the horizontal direction flips, so the picture still follows the pointer). */
export function turnView(s: ViewState, dx: number, dy: number, perPx = 0.4): ViewState {
  const flip = Math.cos(s.pitchDeg * D2R) < -1e-9 ? -1 : 1;
  return { ...s, yawDeg: wrap(s.yawDeg - dx * perPx * flip), pitchDeg: wrap(s.pitchDeg + dy * perPx), ortho: s.auto ? false : s.ortho, auto: false };
}
/** Pan so the scene follows the pointer exactly (heightPx = the viewport's height). */
export function panView(s: ViewState, dx: number, dy: number, heightPx: number, fovDeg: number): ViewState {
  const c = viewCamera(s, fovDeg), k = (2 * c.halfHeight) / Math.max(1, heightPx);
  return { ...s, target: [0, 1, 2].map((i) => s.target[i] - c.right[i] * dx * k + c.up[i] * dy * k) as [number, number, number] };
}
export const dollyView = (s: ViewState, factor: number, min: number, max: number): ViewState => ({ ...s, distance: Math.min(max, Math.max(min, s.distance * factor)) });
export const toAxis = (s: ViewState, a: AxisView): ViewState => ({ ...s, yawDeg: AXIS_VIEWS[a].yawDeg, pitchDeg: AXIS_VIEWS[a].pitchDeg, ortho: true, auto: s.auto || !s.ortho });

/** The opposite side of an axis view (front ↔ back, right ↔ left, top ↔ bottom). */
export const OPPOSITE_AXIS: Record<AxisView, AxisView> = { front: "back", back: "front", right: "left", left: "right", top: "bottom", bottom: "top" };
/** Clicking an axis ball of the gizmo: look along that axis; clicking the axis already shown goes to the opposite side (Blender's navigation gizmo). */
export function clickAxis(s: ViewState, a: AxisView): ViewState { return toAxis(s, axisNameOf(s) === a ? OPPOSITE_AXIS[a] : a); }
/** Halfway between two views, t from 0 to 1: turns by the shorter way round, distance on a log scale. The projection changes at the end. */
export function lerpView(a: ViewState, b: ViewState, t: number): ViewState {
  const k = (x: number, y: number) => x + (y - x) * t, w = (d: number) => wrap(d);
  return { yawDeg: wrap(a.yawDeg + w(b.yawDeg - a.yawDeg) * t), pitchDeg: wrap(a.pitchDeg + w(b.pitchDeg - a.pitchDeg) * t), distance: Math.exp(k(Math.log(a.distance), Math.log(b.distance))),
    target: [k(a.target[0], b.target[0]), k(a.target[1], b.target[1]), k(a.target[2], b.target[2])], ortho: t >= 1 ? b.ortho : a.ortho, auto: t >= 1 ? b.auto : a.auto };
}

/** A sphere around what is selected (the app computes it). */
export interface SelectionBounds {
  center: [number, number, number]; radius: number;
  /** Optional: the points (e.g. the corners of a box) the scene really fills. With them Fit tightens the framing for the current direction and window shape instead of using one sphere, so a long scene is not drawn small. */
  points?: readonly (readonly [number, number, number])[];
}
/** View Selected: the selection in the middle, the camera just far enough that its bounding sphere fits the height (direction kept). */
export function frameView(s: ViewState, b: SelectionBounds, fovDeg: number, margin = 1.15, aspect?: number): ViewState {
  if (b.points && b.points.length > 0 && aspect && aspect > 0 && !s.ortho) return fitPoints(s, b.points, fovDeg, aspect, margin);
  return { ...s, target: [...b.center] as [number, number, number], distance: (Math.max(b.radius, 1e-6) * margin) / Math.sin((fovDeg * D2R) / 2) };
}
/** Perspective framing that keeps every point inside the picture for the view direction of `s`: the target moves to the middle of what is seen, the distance is the smallest that fits (times `margin`). `aspect` = width / height. */
export function fitPoints(s: ViewState, pts: readonly (readonly [number, number, number])[], fovDeg: number, aspect: number, margin = 1.15): ViewState {
  const c = viewCamera(s, fovDeg), th = Math.tan((fovDeg * D2R) / 2), tw = th * aspect, dot = (a: readonly number[], v: readonly number[]) => a[0] * v[0] + a[1] * v[1] + a[2] * v[2];
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const p of pts) { const x = dot(p, c.right), y = dot(p, c.up); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, tz = dot(c.target, c.back); // the new target: the middle of what is seen, at the old target's depth
  const t0 = c.target, shift = [cx - dot(t0, c.right), cy - dot(t0, c.up)];
  const target: [number, number, number] = [t0[0] + c.right[0] * shift[0] + c.up[0] * shift[1], t0[1] + c.right[1] * shift[0] + c.up[1] * shift[1], t0[2] + c.right[2] * shift[0] + c.up[2] * shift[1]];
  let d = 1e-6;
  for (const p of pts) { const zc = dot(p, c.back) - tz, x = Math.abs(dot(p, c.right) - cx), y = Math.abs(dot(p, c.up) - cy); d = Math.max(d, zc + x / tw, zc + y / th); }
  return { ...s, target, distance: d * margin };
}
/** Orbit around a point: the camera stays where it is and turns to look at `center`, which becomes the point the view turns about. */
export function pivotView(s: ViewState, center: [number, number, number], fovDeg: number): ViewState {
  const pos = viewCamera(s, fovDeg).position, d = [0, 1, 2].map((i) => pos[i] - center[i]), r = Math.hypot(d[0], d[1], d[2]);
  if (r < 1e-9) return { ...s, target: [...center] as [number, number, number] };
  const pitch = Math.asin(Math.max(-1, Math.min(1, d[1] / r))) / D2R, flip = Math.cos(s.pitchDeg * D2R) < -1e-9;
  const yaw = Math.atan2(d[0], d[2]) / D2R;
  return { ...s, target: [...center] as [number, number, number], distance: r, yawDeg: flip ? wrap(yaw + 180) : yaw, pitchDeg: flip ? wrap(180 - pitch) : pitch };
}
/** The nearest zoom for a selection of this size (so a small part can be looked at closely, Blender-like). */
export const minDistanceFor = (b: SelectionBounds | null, min: number): number => (b ? Math.min(min, Math.max(b.radius * 1.2, 1e-3)) : min);

export interface KeyLike { key: string; code: string; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean; shiftKey?: boolean }
/** The state after a view key, or null when the key is not one. */
export function viewKey(s: ViewState, e: KeyLike, home: ViewState, min: number, max: number, heightPx: number, fovDeg: number): ViewState | null {
  if (e.metaKey || e.altKey) return null;
  const c = !!e.ctrlKey, digit = /^(?:Numpad|Digit)([0-9])$/.exec(e.code)?.[1], step = heightPx * 0.1;
  if (digit === "1") return toAxis(s, c ? "back" : "front");
  if (digit === "3") return toAxis(s, c ? "left" : "right");
  if (digit === "7") return toAxis(s, c ? "bottom" : "top");
  if (digit === "9") return { ...s, yawDeg: wrap(s.yawDeg + 180), pitchDeg: wrap(-s.pitchDeg) };
  if (digit === "4" || digit === "6") { const k = digit === "4" ? -1 : 1; return c ? panView(s, -k * step, 0, heightPx, fovDeg) : turnView(s, -k * STEP, 0, 1); }
  if (digit === "8" || digit === "2") { const k = digit === "8" ? 1 : -1; return c ? panView(s, 0, k * step, heightPx, fovDeg) : turnView(s, 0, k * STEP, 1); }
  if (digit === "5") return { ...s, ortho: !s.ortho, auto: false };
  if (e.code === "Home" || e.code === "NumpadDecimal" || e.code === "Period") return { ...s, target: [...home.target] as [number, number, number], distance: home.distance };
  if (c) return null; // Ctrl + plus / minus stays the app's own zoom
  if (e.code === "NumpadAdd" || e.key === "+") return dollyView(s, 1 / 1.2, min, max);
  if (e.code === "NumpadSubtract" || e.key === "-") return dollyView(s, 1.2, min, max);
  return null;
}

export interface WheelLike { deltaX: number; deltaY: number; deltaMode?: number; wheelDeltaY?: number; ctrlKey?: boolean; shiftKey?: boolean }
/** A trackpad (smooth, two axes) or a mouse wheel (notches)? Chromium / WebKit report wheelDeltaY = -3 × deltaY for a trackpad. */
export const isTrackpad = (e: WheelLike): boolean => !e.deltaMode && (e.deltaX !== 0 && !e.shiftKey ? true : !!e.wheelDeltaY && e.wheelDeltaY === -3 * e.deltaY);

/** The background of a 2D/3D view: a colour apart from the UI around it (panel body), in both themes. `--nb-view-bg` is defined with the themes; the fallback is the field colour. */
export const VIEW_SURFACE = "var(--nb-view-bg, var(--uw-field, #0b0d10))";
export interface ViewportElement {
  addEventListener(t: string, f: (e: any) => void, o?: unknown): void; removeEventListener(t: string, f: (e: any) => void): void;
  setPointerCapture?(id: number): void; style?: Record<string, any>; clientHeight: number; clientWidth?: number;
}
export interface Viewport3DOptions {
  home: ViewState;
  /** For an app that draws in perspective only: the view is never orthographic (key 5, the gizmo's projection button and the axis balls keep the perspective view; the projection button is hidden). */
  perspectiveOnly?: boolean;
  onChange(): void;
  fovDeg?: number; distanceMin?: number; distanceMax?: number;
  /** Where key presses are heard (default: the window, if there is one). */
  /** What the left mouse button does: "orbit" (default) or "select" (as in Blender: the left button is left to the app for selecting, the view turns with the
   *  middle button (Shift = pan, Ctrl = zoom), the wheel and the trackpad; a double click does not reset the view, Home does). Touch and pen still orbit. */
  leftButton?: "orbit" | "select";
  keys?: { addEventListener(t: string, f: (e: any) => void, o?: unknown): void; removeEventListener(t: string, f: (e: any) => void, o?: unknown): void };
  /** What is selected, as a sphere (null = nothing). Enables "." = View Selected, orbiting around the selection and zooming close to it. */
  selection?(): SelectionBounds | null;
  /** Start with "Orbit Around Selection" on (default off). */
  orbitSelection?: boolean;
  /** The whole scene as a sphere (null = nothing to show). Enables Fit (Blender's Frame All): the Fit button of the gizmo and the Home key frame it, direction kept.
   *  Without it Home returns to the `home` framing as before. */
  bounds?(): SelectionBounds | null;
  /** What the right mouse button does: "pan" drags the view sideways (the context menu stays off); default: nothing. */
  rightButton?: "pan";
  /** Length (ms) of the glide when an axis ball, Fit or Home changes the view (default 220; 0 = instant). Stays instant when the user asks for reduced motion. */
  easeMs?: number;
  /** Frame timer, for tests (default requestAnimationFrame). */
  raf?: (f: (nowMs: number) => void) => unknown;
  /** Grab and drag a thing in the view with the left mouse button (see GrabHandler). */
  grab?: GrabHandler;
  /** How far (px) the pointer must move before a press becomes a grab (default 4): a shorter press stays a click for the app. */
  grabSlop?: number;
}
/** Grabbing: the app says whether something is under the pointer, and gets the drag. While a grab runs the view does not turn.
 *  `start` is asked once the pointer has moved `grabSlop` px from where the left button went down (x, y: that press point, in client px);
 *  true starts the grab. `move` gets the pointer (client px) and its movement since the last call; `end(true)` on release,
 *  `end(false)` when Escape cancels (the app puts back what it changed). One grab = one start and exactly one end. */
export interface GrabHandler { start(p: { x: number; y: number }): boolean; move(p: { x: number; y: number; dx: number; dy: number }): void; end(commit: boolean): void }

export interface Viewport3DControl {
  state(): ViewState; fovDeg: number; perspectiveOnly: boolean;
  set(s: ViewState): void;
  axis(a: AxisView): void;
  toggleOrtho(): void;
  home(): void;
  /** Orbit by a pointer movement in px (for a navigation gizmo). */
  orbit(dx: number, dy: number): void;
  /** View Selected: frame the selection (false when nothing is selected). */
  frameSelected(): boolean;
  /** Fit: frame the whole scene (`bounds`), or go to the home framing when there are no bounds. Glides. */
  fit(): void;
  /** The axis ball of the gizmo was clicked: that axis, or the opposite side if it is already shown. Glides. */
  clickAxis(a: AxisView): void;
  /** Zoom by a factor (> 1 = away) and pan by pixels: for the gizmo's handles. */
  zoom(factor: number): void;
  pan(dx: number, dy: number): void;
  /** "Orbit Around Selection": read, or switch on / off. */
  orbitSelection(on?: boolean): boolean;
  dispose(): void;
}
const typing = (t: any) => !!t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName ?? ""));

export function attachViewport3D(el: ViewportElement, o: Viewport3DOptions): Viewport3DControl {
  const fov = o.fovDeg ?? 35, min = o.distanceMin ?? 0.5, max = o.distanceMax ?? 4000;
  const copy = (s: ViewState): ViewState => ({ ...s, target: [...s.target] as [number, number, number] });
  const P = (n: ViewState): ViewState => (o.perspectiveOnly ? { ...n, ortho: false, auto: false } : n);
  let s = P(copy(o.home)), over = false, orbitSel = !!o.orbitSelection, pivoted = false, wheelAt = 0;
  const set = (n: ViewState) => { cancelGlide(); s = P(n); o.onChange(); };
  // Glide: from the current view to `n` in easeMs; any other change of the view (a drag, a key) stops it.
  let glide = 0;
  const cancelGlide = () => { glide++; };
  const reduced = () => { try { return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; } };
  const goto = (n0: ViewState) => {
    const n = P(n0), ms = o.easeMs ?? 220, raf = o.raf ?? (typeof requestAnimationFrame === "function" ? (f: (t: number) => void) => requestAnimationFrame(f) : null);
    if (!(ms > 0) || !raf || reduced()) { set(n); return; }
    cancelGlide(); const id = glide, a = s; let t0 = -1;
    const step = (now: number) => { if (id !== glide) return; if (t0 < 0) t0 = now; const t = Math.min(1, (now - t0) / ms), e = t * t * (3 - 2 * t); s = lerpView(a, n, e); o.onChange(); if (t < 1) raf(step); };
    raf(step);
  };
  const aspect = (): number | undefined => (el.clientWidth && el.clientHeight ? el.clientWidth / el.clientHeight : undefined);
  const fitAll = () => { const b = o.bounds?.() ?? null; goto(b ? { ...frameView(s, b, fov, undefined, aspect()), ortho: s.ortho } : copy(o.home)); };
  const sel = () => (o.selection ? o.selection() : null);
  const near0 = () => minDistanceFor(sel(), min);
  /** At the start of a turn: make the selection the centre (once per gesture). */
  const turn = (n: () => ViewState) => { if (orbitSel && !pivoted) { pivoted = true; const b = sel(); if (b) s = pivotView(s, b.center, fov); } set(n()); };
  const frame = () => { const b = sel(); if (!b) return false; set(frameView(s, b, fov, undefined, aspect())); return true; };
  const pts = new Map<number, { x: number; y: number; button: number }>(); let pinch = 0;
  const off: Array<() => void> = [];
  const add = (target: any, t: string, f: (e: any) => void, opt?: unknown) => { target.addEventListener(t, f, opt); off.push(() => target.removeEventListener(t, f, opt)); };
  add(el, "pointerenter", () => { over = true; });
  add(el, "pointerleave", () => { over = false; });
  const selectLeft = o.leftButton === "select", slop = o.grabSlop ?? 4;
  // Grab: "armed" from a left press until it has moved `slop` px, then "on" (the app took it), or handed back to orbiting / the app.
  let grab: { id: number; x0: number; y0: number; x: number; y: number; state: "armed" | "on" | "dead" } | null = null;
  const endGrab = (commit: boolean) => { if (grab?.state === "on") { grab.state = "dead"; o.grab!.end(commit); } };
  add(el, "pointerdown", (e) => {
    if (e.button === 2 && o.rightButton !== "pan") return;
    if (o.grab && e.button === 0 && (e.pointerType ?? "mouse") === "mouse" && !grab) { over = true; grab = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, state: "armed" }; if (!selectLeft) e.preventDefault?.(); return; }
    if (selectLeft && e.button === 0 && (e.pointerType ?? "mouse") === "mouse") return; // the app selects with it
    e.preventDefault?.(); over = true; pts.set(e.pointerId, { x: e.clientX, y: e.clientY, button: e.button });
    try { el.setPointerCapture?.(e.pointerId); } catch { /* not capturable */ }
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); }
  });
  add(el, "pointermove", (e) => {
    if (grab && e.pointerId === grab.id) {
      if (grab.state === "armed") {
        if (Math.hypot(e.clientX - grab.x0, e.clientY - grab.y0) < slop) return;
        if (o.grab!.start({ x: grab.x0, y: grab.y0 })) { grab.state = "on"; try { el.setPointerCapture?.(e.pointerId); } catch { /* not capturable */ } }
        else { const g = grab; grab = null; if (selectLeft) return; pts.set(g.id, { x: g.x, y: g.y, button: 0 }); try { el.setPointerCapture?.(g.id); } catch { /* not capturable */ } } // nothing there: the drag turns the view as before
      }
      if (grab) { if (grab.state === "on") { const dx = e.clientX - grab.x, dy = e.clientY - grab.y; grab.x = e.clientX; grab.y = e.clientY; if (dx || dy) o.grab!.move({ x: e.clientX, y: e.clientY, dx, dy }); } return; }
    }
    const p = pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (!dx && !dy) return;
    if (pts.size >= 2) { const [a, b] = [...pts.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); let n = s; if (pinch > 0 && d > 0) n = dollyView(n, pinch / d, near0(), max); pinch = d; set(panView(n, dx / 2, dy / 2, el.clientHeight, fov)); return; }
    if (e.shiftKey || p.button === 2) set(panView(s, dx, dy, el.clientHeight, fov));
    else if (e.ctrlKey || e.metaKey) set(dollyView(s, Math.exp(dy * 0.008), near0(), max));
    else turn(() => turnView(s, dx, dy));
  });
  const up = (e: any) => { if (grab && e.pointerId === grab.id) { endGrab(e.type !== "pointercancel"); grab = null; return; } pts.delete(e.pointerId); pinch = 0; if (!pts.size) pivoted = false; };
  add(el, "pointerup", up); add(el, "pointercancel", up);
  add(el, "wheel", (e) => {
    e.preventDefault?.();
    const now = Date.now(); if (now - wheelAt > 300 && !pts.size) pivoted = false; wheelAt = now;   // a new trackpad gesture
    if (isTrackpad(e)) {
      if (e.ctrlKey || e.metaKey) set(dollyView(s, Math.exp(e.deltaY * 0.01), near0(), max));
      else if (e.shiftKey) set(panView(s, -e.deltaX, -e.deltaY, el.clientHeight, fov));
      else turn(() => turnView(s, -e.deltaX, -e.deltaY));
      return;
    }
    const d = e.deltaY || e.deltaX; // Chromium turns Shift + wheel into deltaX
    if (e.shiftKey) set(panView(s, 0, -d * 0.5, el.clientHeight, fov));
    else if (e.ctrlKey && Math.abs(d) >= 50) set(panView(s, -d * 0.5, 0, el.clientHeight, fov));
    else set(dollyView(s, Math.exp(d * (e.ctrlKey ? 0.01 : 0.0015)), near0(), max)); // ctrlKey with a small delta is a pinch
  }, { passive: false });
  if (!selectLeft) add(el, "dblclick", () => set(copy(o.home)));
  add(el, "contextmenu", (e) => e.preventDefault?.());
  add(el, "auxclick", (e) => e.preventDefault?.());
  const keys = o.keys ?? (typeof window !== "undefined" ? window : undefined);
  if (keys) add(keys, "keydown", (e) => {
    if (e.key === "Escape" && grab?.state === "on") { endGrab(false); e.preventDefault?.(); e.stopPropagation?.(); return; }
    if (!over || e.defaultPrevented || typing(e.target)) return;
    if ((e.code === "NumpadDecimal" || e.code === "Period") && !e.metaKey && !e.altKey && !e.ctrlKey && frame()) { e.preventDefault?.(); e.stopPropagation?.(); return; }
    if (e.code === "Home" && !e.ctrlKey && !e.metaKey && !e.altKey && o.bounds) { e.preventDefault?.(); e.stopPropagation?.(); fitAll(); return; }
    const n = viewKey(s, e, o.home, near0(), max, el.clientHeight, fov); if (!n) return;
    e.preventDefault?.(); e.stopPropagation?.(); set(n);
  }, true);
  if (el.style) { el.style.touchAction = "none"; el.style.cursor = selectLeft ? "default" : "grab"; if (!el.style.background) el.style.background = VIEW_SURFACE; }
  return {
    state: () => s, fovDeg: fov, perspectiveOnly: !!o.perspectiveOnly, set,
    axis: (a) => goto(toAxis(s, a)),
    clickAxis: (a) => goto(clickAxis(s, a)),
    fit: fitAll,
    zoom: (f) => set(dollyView(s, f, near0(), max)),
    pan: (dx, dy) => set(panView(s, dx, dy, el.clientHeight, fov)),
    toggleOrtho: () => set({ ...s, ortho: !s.ortho, auto: false }),
    home: () => goto(copy(o.home)),
    orbit: (dx, dy) => set(turnView(s, dx, dy)),
    frameSelected: frame,
    orbitSelection: (on) => { if (on !== undefined) { orbitSel = on; pivoted = false; } return orbitSel; },
    dispose: () => { endGrab(false); grab = null; for (const f of off) f(); },
  };
}

/** How far (degrees) a hinge turns when the thing grabbed on it is dragged by (dx, dy) px on screen (y down).
 *  `pivot` and `axis` (unit vector) give the hinge, `grab` the grabbed point, all in world units; `view` is the view's state and
 *  `heightPx` the view's height. A positive angle is a right-handed turn about `axis`. The grabbed point follows the pointer along
 *  the on-screen direction it can move in; when that direction is nearly hidden (the point would move toward or away from the eye),
 *  the answer stays bounded instead of jumping. Call it for each small pointer movement with the grabbed point's current place. */
export function hingeDragAngle(q: { view: ViewState; fovDeg: number; heightPx: number; pivot: number[]; axis: number[]; grab: number[]; dx: number; dy: number }): number {
  const cam = viewCamera(q.view, q.fovDeg), r = [q.grab[0] - q.pivot[0], q.grab[1] - q.pivot[1], q.grab[2] - q.pivot[2]], a = q.axis;
  const t = [a[1] * r[2] - a[2] * r[1], a[2] * r[0] - a[0] * r[2], a[0] * r[1] - a[1] * r[0]]; // the grabbed point's movement per radian
  const len = Math.hypot(t[0], t[1], t[2]); if (len < 1e-9 || q.heightPx <= 0) return 0;
  const dot = (u: number[], v: readonly number[]) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const depth = dot([cam.position[0] - q.grab[0], cam.position[1] - q.grab[1], cam.position[2] - q.grab[2]], cam.back);
  const half = q.view.ortho ? cam.halfHeight : cam.halfHeight * Math.max(depth, 1e-6) / q.view.distance; // half the visible height at the grabbed point
  const k = q.heightPx / 2 / half, sx = dot(t, cam.right) * k, sy = -dot(t, cam.up) * k; // px per radian on screen
  const s2 = Math.max(sx * sx + sy * sy, (0.25 * len * k) ** 2);
  return ((q.dx * sx + q.dy * sy) / s2) * (180 / Math.PI);
}
