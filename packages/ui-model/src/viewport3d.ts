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

/** A sphere around what is selected (the app computes it). */
export interface SelectionBounds { center: [number, number, number]; radius: number }
/** View Selected: the selection in the middle, the camera just far enough that its bounding sphere fits the height (direction kept). */
export function frameView(s: ViewState, b: SelectionBounds, fovDeg: number, margin = 1.15): ViewState {
  return { ...s, target: [...b.center] as [number, number, number], distance: (Math.max(b.radius, 1e-6) * margin) / Math.sin((fovDeg * D2R) / 2) };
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

export interface ViewportElement {
  addEventListener(t: string, f: (e: any) => void, o?: unknown): void; removeEventListener(t: string, f: (e: any) => void): void;
  setPointerCapture?(id: number): void; style?: Record<string, any>; clientHeight: number;
}
export interface Viewport3DOptions {
  home: ViewState;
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
}
export interface Viewport3DControl {
  state(): ViewState; fovDeg: number;
  set(s: ViewState): void;
  axis(a: AxisView): void;
  toggleOrtho(): void;
  home(): void;
  /** Orbit by a pointer movement in px (for a navigation gizmo). */
  orbit(dx: number, dy: number): void;
  /** View Selected: frame the selection (false when nothing is selected). */
  frameSelected(): boolean;
  /** "Orbit Around Selection": read, or switch on / off. */
  orbitSelection(on?: boolean): boolean;
  dispose(): void;
}
const typing = (t: any) => !!t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName ?? ""));

export function attachViewport3D(el: ViewportElement, o: Viewport3DOptions): Viewport3DControl {
  const fov = o.fovDeg ?? 35, min = o.distanceMin ?? 0.5, max = o.distanceMax ?? 4000;
  const copy = (s: ViewState): ViewState => ({ ...s, target: [...s.target] as [number, number, number] });
  let s = copy(o.home), over = false, orbitSel = !!o.orbitSelection, pivoted = false, wheelAt = 0;
  const set = (n: ViewState) => { s = n; o.onChange(); };
  const sel = () => (o.selection ? o.selection() : null);
  const near0 = () => minDistanceFor(sel(), min);
  /** At the start of a turn: make the selection the centre (once per gesture). */
  const turn = (n: () => ViewState) => { if (orbitSel && !pivoted) { pivoted = true; const b = sel(); if (b) s = pivotView(s, b.center, fov); } set(n()); };
  const frame = () => { const b = sel(); if (!b) return false; set(frameView(s, b, fov)); return true; };
  const pts = new Map<number, { x: number; y: number; button: number }>(); let pinch = 0;
  const off: Array<() => void> = [];
  const add = (target: any, t: string, f: (e: any) => void, opt?: unknown) => { target.addEventListener(t, f, opt); off.push(() => target.removeEventListener(t, f, opt)); };
  add(el, "pointerenter", () => { over = true; });
  add(el, "pointerleave", () => { over = false; });
  const selectLeft = o.leftButton === "select";
  add(el, "pointerdown", (e) => {
    if (e.button === 2) return;
    if (selectLeft && e.button === 0 && (e.pointerType ?? "mouse") === "mouse") return; // the app selects with it
    e.preventDefault?.(); over = true; pts.set(e.pointerId, { x: e.clientX, y: e.clientY, button: e.button });
    try { el.setPointerCapture?.(e.pointerId); } catch { /* not capturable */ }
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); }
  });
  add(el, "pointermove", (e) => {
    const p = pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (!dx && !dy) return;
    if (pts.size >= 2) { const [a, b] = [...pts.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); let n = s; if (pinch > 0 && d > 0) n = dollyView(n, pinch / d, near0(), max); pinch = d; set(panView(n, dx / 2, dy / 2, el.clientHeight, fov)); return; }
    if (e.shiftKey) set(panView(s, dx, dy, el.clientHeight, fov));
    else if (e.ctrlKey || e.metaKey) set(dollyView(s, Math.exp(dy * 0.008), near0(), max));
    else turn(() => turnView(s, dx, dy));
  });
  const up = (e: any) => { pts.delete(e.pointerId); pinch = 0; if (!pts.size) pivoted = false; };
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
    if (!over || e.defaultPrevented || typing(e.target)) return;
    if ((e.code === "NumpadDecimal" || e.code === "Period") && !e.metaKey && !e.altKey && !e.ctrlKey && frame()) { e.preventDefault?.(); e.stopPropagation?.(); return; }
    const n = viewKey(s, e, o.home, near0(), max, el.clientHeight, fov); if (!n) return;
    e.preventDefault?.(); e.stopPropagation?.(); set(n);
  }, true);
  if (el.style) { el.style.touchAction = "none"; el.style.cursor = selectLeft ? "default" : "grab"; }
  return {
    state: () => s, fovDeg: fov, set,
    axis: (a) => set(toAxis(s, a)),
    toggleOrtho: () => set({ ...s, ortho: !s.ortho, auto: false }),
    home: () => set(copy(o.home)),
    orbit: (dx, dy) => set(turnView(s, dx, dy)),
    frameSelected: frame,
    orbitSelection: (on) => { if (on !== undefined) { orbitSel = on; pivoted = false; } return orbitSel; },
    dispose: () => { for (const f of off) f(); },
  };
}
