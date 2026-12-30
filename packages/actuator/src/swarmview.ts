import type { PanelApi, PanelDef } from "../../core/src";
import { domWidgets } from "./widgets";
import type { RodFieldView } from "@nodebase/stage3d";
import { attachFullscreen, attachView2D, attachViewport3D, frameView, projectView, type FullscreenControl, type OrbitState, type SelectionBounds, type View2D, type ViewState, type ViewportElement } from "@nodebase/ui-model";

// 数千本の見える化（Install／Show）。根元から先端まで 1 本の線で描く。ドラッグで回し、ホイールで拡大。
// Shows thousands of tentacles as one line each (root to tip). Drag to turn, wheel to zoom. Reads the outputs of an `actuator.swarm` node.
/** The camera is the base's standard OrbitState (drag = orbit, wheel = zoom, Shift/middle/right drag = pan, double-click = Home: ui-model attachView3D). pixels per world unit = 1.1 * (short side) / distance, which is what the base's pan assumes (so a pan follows the pointer exactly); the model is centred on target (default y 0.4). */
export const HOME_CAM: OrbitState = { yawDeg: -34.38, pitchDeg: 14.32, distance: 1.375, target: [0, 0.4, 0] };
/** The "view all" camera for the swarm as it is now: centred on the bounding box of the places, far enough that the whole box (plus the tentacle length) is in view on the short side (the view shows distance / 1.1 units across). Used as Home, so Home = Fit. */
export function fitCam(d: Pick<SwarmData, "x" | "y" | "z">, yawDeg = HOME_CAM.yawDeg, pitchDeg = HOME_CAM.pitchDeg): OrbitState {
  const n = d.x.length; if (!n) return { ...HOME_CAM, target: [...HOME_CAM.target] };
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < n; i++) { if (d.x[i] < x0) x0 = d.x[i]; if (d.x[i] > x1) x1 = d.x[i]; if (d.y[i] < y0) y0 = d.y[i]; if (d.y[i] > y1) y1 = d.y[i]; if (d.z[i] < z0) z0 = d.z[i]; if (d.z[i] > z1) z1 = d.z[i]; }
  const r = Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + VIEW_LEN;
  return { yawDeg, pitchDeg, distance: Math.max(0.2, 2.5 * r), target: [(x0 + x1) / 2, (y0 + y1) / 2 + VIEW_LEN / 2, (z0 + z1) / 2] };
}
/** The standard (Blender-like) viewport of ui-core: the whole swarm as a sphere (Fit / Home frame it), the home view, and the projection of the tentacles through the same camera. */
export const FOV = 35;
/** `aspect` = width / height of the canvas: a tall canvas needs a larger sphere, because the view is framed by its height. */
export function swarmBounds(d: Pick<SwarmData, "x" | "y" | "z">, aspect = 1): SelectionBounds | null {
  const n = d.x.length; if (!n) return null;
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < n; i++) { if (d.x[i] < x0) x0 = d.x[i]; if (d.x[i] > x1) x1 = d.x[i]; if (d.y[i] < y0) y0 = d.y[i]; if (d.y[i] > y1) y1 = d.y[i]; if (d.z[i] < z0) z0 = d.z[i]; if (d.z[i] > z1) z1 = d.z[i]; }
  const c: [number, number, number] = [(x0 + x1) / 2, (y0 + y1) / 2 + VIEW_LEN / 2, (z0 + z1) / 2];
  return { center: c, radius: Math.max(0.02, Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + VIEW_LEN) / Math.min(1, Math.max(0.2, aspect)) };
}
export const DEFAULT_VIEW: ViewState = { yawDeg: 30, pitchDeg: 14, distance: 1.4, target: [0, 0.4, 0], ortho: false };
export function homeView(d: Pick<SwarmData, "x" | "y" | "z"> | null, aspect = 1): ViewState { const b = d ? swarmBounds(d, aspect) : null; return b ? frameView({ ...DEFAULT_VIEW, target: [...b.center] as [number, number, number] }, b, FOV) : { ...DEFAULT_VIEW, target: [...DEFAULT_VIEW.target] as [number, number, number] }; }
export function projectSwarmView(d: SwarmData, view: ViewState, w: number, h: number, maxMm = 13): { lines: Float32Array; bend: Float32Array } {
  const n = d.x.length, lines = new Float32Array(n * 4), bend = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const e = tentacleEnds(d, i), a = projectView(view, FOV, w, h, [e[0], e[1], e[2]]), b = projectView(view, FOV, w, h, [e[3], e[4], e[5]]);
    if (a && b) { lines[i * 4] = a.x; lines[i * 4 + 1] = a.y; lines[i * 4 + 2] = b.x; lines[i * 4 + 3] = b.y; } else { lines[i * 4] = lines[i * 4 + 1] = lines[i * 4 + 2] = lines[i * 4 + 3] = -1e6; }
    bend[i] = Math.min(1, Math.hypot(d.tipX[i], d.tipY[i]) / Math.max(maxMm, 1e-6));
  }
  return { lines, bend };
}
export interface SwarmData { x: Float32Array; y: Float32Array; z: Float32Array; nx: Float32Array; ny: Float32Array; nz: Float32Array; tipX: Float32Array; tipY: Float32Array }

/** Visual tentacle length in surface units, and the real length it stands for (mm). */
export const VIEW_LEN = 0.05, REAL_LEN_MM = 110;

/** Root and tip of tentacle i in surface units. The tip is bent along the two tangent directions by tipX/tipY (mm). */
export function tentacleEnds(d: SwarmData, i: number): [number, number, number, number, number, number] {
  const nx = d.nx[i], ny = d.ny[i], nz = d.nz[i];
  // tangent basis from the normal (any stable perpendicular)
  const ax = Math.abs(ny) < 0.9 ? 0 : 1, ay = Math.abs(ny) < 0.9 ? 1 : 0;
  let t1x = ay * nz - 0 * ny, t1y = 0 * nx - ax * nz, t1z = ax * ny - ay * nx; const l = Math.hypot(t1x, t1y, t1z) || 1; t1x /= l; t1y /= l; t1z /= l;
  const t2x = ny * t1z - nz * t1y, t2y = nz * t1x - nx * t1z, t2z = nx * t1y - ny * t1x;
  const bx = (d.tipX[i] / REAL_LEN_MM) * VIEW_LEN, by = (d.tipY[i] / REAL_LEN_MM) * VIEW_LEN;
  return [d.x[i], d.y[i], d.z[i], d.x[i] + nx * VIEW_LEN + t1x * bx + t2x * by, d.y[i] + ny * VIEW_LEN + t1y * bx + t2y * by, d.z[i] + nz * VIEW_LEN + t1z * bx + t2z * by];
}

/** Project every tentacle to the screen. Returns [x0,y0,x1,y1, ...] in pixels and the bend (0..1) of each. */
export function projectSwarm(d: SwarmData, cam: OrbitState, w: number, h: number, maxMm = 13): { lines: Float32Array; bend: Float32Array } {
  const n = d.x.length, lines = new Float32Array(n * 4), bend = new Float32Array(n);
  const yo = (-cam.yawDeg * Math.PI) / 180, po = (cam.pitchDeg * Math.PI) / 180, cy = Math.cos(yo), sy = Math.sin(yo), cp = Math.cos(po), sp = Math.sin(po), s = (Math.min(w, h) * 1.1) / cam.distance, [tx, ty, tz] = cam.target;
  const pr = (x: number, y: number, z: number, o: number) => {
    const X = x - tx, Y = y - ty, Z = z - tz, x1 = X * cy + Z * sy, z1 = -X * sy + Z * cy, y1 = Y * cp - z1 * sp; // centre on the target, tilt by pitch
    lines[o] = w / 2 + x1 * s; lines[o + 1] = h / 2 - y1 * s;
  };
  for (let i = 0; i < n; i++) { const e = tentacleEnds(d, i); pr(e[0], e[1], e[2], i * 4); pr(e[3], e[4], e[5], i * 4 + 2); bend[i] = Math.min(1, Math.hypot(d.tipX[i], d.tipY[i]) / Math.max(maxMm, 1e-6)); }
  return { lines, bend };
}

/** One tentacle seen from the side: a gentle arc from the root (0,0) up to the tip (bend, len). Returns [x,y] pairs, y up, in mm. Bend grows like the square of the height (a cantilever), so the tip stays at the given offset. */
export function singleCurve(bendMm: number, lenMm = REAL_LEN_MM, steps = 16): Float32Array {
  const o = new Float32Array((steps + 1) * 2);
  for (let k = 0; k <= steps; k++) { const u = k / steps; o[k * 2] = bendMm * u * u; o[k * 2 + 1] = lenMm * u - (bendMm * bendMm / (2 * lenMm)) * u * u; }
  return o;
}

const get = (api: PanelApi, node: string, port: string): Float32Array => (api.getOutput(node, port) as Float32Array | undefined) ?? new Float32Array(0);
export function readSwarm(api: PanelApi, node: string): SwarmData | null {
  const d: SwarmData = { x: get(api, node, "posX"), y: get(api, node, "posY"), z: get(api, node, "posZ"), nx: get(api, node, "nx"), ny: get(api, node, "ny"), nz: get(api, node, "nz"), tipX: get(api, node, "tipX"), tipY: get(api, node, "tipY") };
  return d.x.length && d.tipX.length === d.x.length && d.nx.length === d.x.length ? d : null;
}

interface Ctx2D { clearRect(x: number, y: number, w: number, h: number): void; beginPath(): void; moveTo(x: number, y: number): void; lineTo(x: number, y: number): void; stroke(): void; strokeStyle: string; lineWidth: number; fillText(t: string, x: number, y: number): void; arc(x: number, y: number, r: number, a0: number, a1: number): void; fill(): void; font: string; fillStyle: string }
interface CanvasEl { width: number; height: number; style: { width: string; height: string; display: string }; getContext(k: "2d"): Ctx2D | null; addEventListener(t: string, f: (e: never) => void, o?: unknown): void; getBoundingClientRect(): { width: number; height: number } }
interface Host { ownerDocument: { createElement(tag: string): unknown }; appendChild(c: unknown): unknown; getBoundingClientRect(): { width: number; height: number } }

const HOME_2D: View2D = { x: 0, y: 0, zoom: 1 };
/** Single-unit view: node "unit" (else the first unit of "swarm") drawn large from the side, E–W on the left and N–S on the right, at true scale (110 mm). */
function drawSingle(g: Ctx2D, api: PanelApi, w: number, h: number, v: View2D = HOME_2D) {
  (g as unknown as { setTransform?(a: number, b: number, c: number, d: number, e: number, f: number): void }).setTransform?.(v.zoom, 0, 0, v.zoom, v.x, v.y); // zoom / pan of the two side views (attachView2D)
  const d = readSwarm(api, "unit") ?? readSwarm(api, "swarm");
  const unitMax = (api.getGraph().nodes.find((n) => n.id === (readSwarm(api, "unit") ? "unit" : "swarm"))?.params as Record<string, number> | undefined)?.maxMm;
  g.fillStyle = "#888"; g.font = "11px sans-serif";
  if (!d) { g.fillText("— actuator.swarm (id: unit)", 12, 20); return; }
  const scale = (h * 0.78) / REAL_LEN_MM, base = h * 0.9, pw = w / 2;
  const views: [string, number][] = [["E–W", d.tipX[0]], ["N–S", d.tipY[0]]];
  views.forEach(([label, bend], vi) => {
    const cx = pw * vi + pw / 2, c = singleCurve(bend);
    g.strokeStyle = "#555"; g.lineWidth = 1; g.beginPath(); g.moveTo(cx - 40, base); g.lineTo(cx + 40, base); g.moveTo(cx, base); g.lineTo(cx, base - REAL_LEN_MM * scale); g.stroke();
    // centre line (no bend) and the maximum bend on both sides, dashed
    const mx = (unitMax ?? 13), cm = singleCurve(mx), dash = (g as unknown as { setLineDash?(a: number[]): void }).setLineDash;
    dash?.call(g, [5, 4]); g.strokeStyle = "#888"; g.lineWidth = 1; g.beginPath(); g.moveTo(cx, base); g.lineTo(cx, base - REAL_LEN_MM * scale); g.stroke();
    dash?.call(g, [2, 4]); g.strokeStyle = "#8888"; g.beginPath();
    for (const sg of [1, -1]) { for (let k = 0; k < cm.length / 2; k++) { const x = cx + sg * cm[k * 2] * scale, y = base - cm[k * 2 + 1] * scale; if (k) g.lineTo(x, y); else g.moveTo(x, y); } g.moveTo(cx, base); }
    g.stroke(); dash?.call(g, []);
    g.strokeStyle = "#6aa8ff"; g.lineWidth = 6; g.beginPath();
    for (let k = 0; k < c.length / 2; k++) { const x = cx + c[k * 2] * scale, y = base - c[k * 2 + 1] * scale; if (k) g.lineTo(x, y); else g.moveTo(x, y); }
    g.stroke();
    g.fillStyle = "#888"; g.fillText(`${label}  ${bend.toFixed(1)} mm`, pw * vi + 10, 18);
  });
  g.fillText("110 mm", 8, h - 8); g.fillText(`┄ 中心線 · ⋯ 最大 ±${(unitMax ?? 13).toFixed(0)} mm / ┄ centre · ⋯ max ±${(unitMax ?? 13).toFixed(0)} mm`, 8, h - 22);
}
/** True when the wave driver ("swarm.wave") was set up for a different count / cols / surface than the swarm: its drive length is not 4 wires x the swarm's tentacles. */
export function driverMismatch(api: { getOutput(n: string, p: string): unknown }, swarmId = "swarm", driverId = "swarm.wave"): boolean {
  const drv = api.getOutput(driverId, "drive") as Float32Array | undefined, pos = api.getOutput(swarmId, "posX") as Float32Array | undefined;
  return !!drv && !!pos && drv.length > 0 && pos.length > 0 && drv.length % (pos.length * 4) !== 0;
}
/** The app tells which view each mode opens with (Unit: the single unit large; Install/Show: the swarm). Read each time the panel is mounted. */
let initialSingle: (() => boolean) | null = null;
export const setViewInitial = (fn: (() => boolean) | null): void => { initialSingle = fn; };
/** The Swarm view comes in two panels: "actuator.view" (the app chooses 2D single unit or the swarm per mode; the │ button switches) and "actuator.view3d" (always the 3D swarm, so the swarm and the single unit can be shown side by side). */
const SHAPES = [{ id: 0, ja: "平面", en: "Plane" }, { id: 1, ja: "波", en: "Wave" }, { id: 2, ja: "うさぎ", en: "Bunny" }] as const;
function makeSwarmView(cfg: { id: string; title: string; icon: string; fixed3d: boolean }): PanelDef { let singleMode = false, thick = false, redraw: (() => void) | null = null, fsCtl: FullscreenControl | null = null;
return {
  id: cfg.id,
  title: cfg.title,
  icon: cfg.icon,
  slot: "own",
  minSize: { w: 240, h: 200 },
  maxInstances: 1,
  actions() { return [...(cfg.fixed3d ? [] : [{ id: "single", icon: "│", ja: "単体", en: "Single", pressed: singleMode, run() { singleMode = !singleMode; redraw?.(); } }]), ...(fsCtl?.supported() ? [{ id: "fullscreen", icon: "⛶", ja: "フルスクリーン（F、Esc で戻る）", en: "Full screen (F; Esc leaves)", pressed: fsCtl.on(), run() { fsCtl?.toggle(); } }] : [])]; },
  mount(container, api) {
    const host = container as unknown as Host; 
    singleMode = cfg.fixed3d ? false : initialSingle ? initialSingle() : singleMode;
    const hs = (host as unknown as { style?: Record<string, string> }).style; if (hs) { hs.height = "100%"; hs.minHeight = "0"; hs.overflow = "hidden"; hs.position = "relative"; } // fill the panel: without it the canvas default (150 px) sets the host height
    const cv = host.ownerDocument.createElement("canvas") as CanvasEl; cv.style.display = "block"; host.appendChild(cv);
    // Swarm 3D: shape (plane / wave / bunny) and thickness buttons, in a fixed bar over the top-left corner of the canvas (it never moves anything).
    const shapeBtns: { b: ReturnType<ReturnType<typeof domWidgets>["domToggleButton"]>; id: number }[] = []; let thickBtn: ReturnType<ReturnType<typeof domWidgets>["domToggleButton"]> | null = null, srcBtn: ReturnType<ReturnType<typeof domWidgets>["domToggleButton"]> | null = null, realBtn: ReturnType<ReturnType<typeof domWidgets>["domToggleButton"]> | null = null;
    const curShape = () => Number((api.getGraph().nodes.find((n) => n.id === "swarm")?.params as Record<string, number> | undefined)?.surface ?? 2);
    if (cfg.fixed3d) {
      const bar = host.ownerDocument.createElement("div") as { style: Record<string, string>; appendChild(c: unknown): unknown }; bar.style.position = "absolute"; bar.style.top = "4px"; bar.style.left = "4px"; bar.style.zIndex = "2"; bar.style.display = "flex"; bar.style.gap = "4px"; (host as unknown as { style: Record<string, string> }).style.position = "relative";
      for (const sh of SHAPES) { const b = domWidgets().domToggleButton({ label: `${sh.ja} / ${sh.en}`, title: "多数の並べ方 / how the many are laid out", testId: `swarm-shape-${sh.id}`, on: curShape() === sh.id, onToggle: () => { for (const n of api.getGraph().nodes) if ((n.type === "actuator.swarm" && n.id === "swarm") || n.type === "actuator.wave4") api.send({ type: "setParam", node: n.id, key: "surface", value: sh.id }); } }); bar.appendChild(b.el); shapeBtns.push({ b, id: sh.id }); }
      const srcOn = () => Number((api.getGraph().nodes.find((n) => n.id === "show.src")?.params as Record<string, number> | undefined)?.sel ?? 0) >= 0.5;
      srcBtn = domWidgets().domToggleButton({ label: "Motion の動き / Motion", title: "オン: Motion モードで作った 1 ユニットの動きを全員が踏襲、オフ: Show の波 / on: every tentacle repeats the one-unit motion made in Motion, off: the Show waves", testId: "swarm-from-motion", on: srcOn(), onToggle: () => { api.send({ type: "setParam", node: "show.src", key: "sel", value: srcOn() ? 0 : 1 }); srcBtn?.update({ on: !srcOn() }); } });
      realBtn = domWidgets().domToggleButton({ label: "実写風 / Realistic", title: "オン: 物理ベースの質感と環境光で描く（材質は仮の値）、オフ: 線画 / on: physically based material and environment light (material values are provisional), off: line drawing", testId: "swarm-realistic", on: false, onToggle: () => { void setReal(!realOn); } });
      thickBtn = domWidgets().domToggleButton({ label: "太さ / Thick", title: "オン: 太さも表示、オフ: 中心線だけ / on: show thickness, off: centre line only", testId: "swarm-thick", on: thick, onToggle: () => { thick = !thick; thickBtn?.update({ on: thick }); redraw?.(); } });
      bar.appendChild(srcBtn.el); bar.appendChild(realBtn.el); bar.appendChild(thickBtn.el); host.appendChild(bar);
    }
    let nodeId = "swarm", pending = false, v2: View2D = { ...HOME_2D };
    // The standard camera of the base (ui-model): the 3D controller works in the Swarm view, the 2D one in the single-unit view. Each ignores events of the other mode.
    const gate = (want: boolean): ViewportElement => { const map = new Map<unknown, unknown>(); const el = cv as unknown as { addEventListener(t: string, f: (e: never) => void, o?: unknown): void; removeEventListener(t: string, f: (e: never) => void): void; setPointerCapture?(id: number): void; getBoundingClientRect(): unknown };
      return { style: cv.style as unknown as Record<string, string>, get clientHeight() { return cv.height; }, addEventListener: (t: string, f: (e: never) => void, o?: unknown) => { const wrapped = (e: never) => { if (singleMode === want) f(e); }; map.set(f, wrapped); el.addEventListener(t, wrapped, o); }, removeEventListener: (t: string, f: (e: never) => void) => { const wrapped = map.get(f) as ((e: never) => void) | undefined; if (wrapped) el.removeEventListener(t, wrapped); }, setPointerCapture: (id: number) => el.setPointerCapture?.(id), getBoundingClientRect: () => el.getBoundingClientRect() } as unknown as ViewportElement; };
    const fs = attachFullscreen(host as never, { onChange: () => draw() }); fsCtl = fs;
    let fitted = false;
    const ctl = attachViewport3D(gate(false), { home: homeView(readSwarm(api, nodeId)), bounds: () => { const dd = readSwarm(api, nodeId); return dd ? swarmBounds(dd, cv.width / Math.max(1, cv.height)) : null; }, onChange: () => draw(), fovDeg: FOV, distanceMin: 0.02, distanceMax: 60 });
    const gizmo = domWidgets().domViewGizmo?.(ctl, { fit: true, corner: true }); if (gizmo) host.appendChild(gizmo.el);
    attachView2D(gate(true) as never, { get: () => v2, set: (v) => { v2 = v; draw(); }, home: () => ({ ...HOME_2D }), minZoom: 0.3, maxZoom: 8 });
    for (const t of ["pointermove", "pointerup", "wheel"]) cv.addEventListener(t, (() => draw()) as never, { passive: true });
    const stopResize = domWidgets().onPanelResize(host, () => draw());
    // A mode switch may keep this panel mounted: take the new mode's default view again (the event of the base's workspaces; plain string, this package does not import the React ui).
    const onMode = () => { if (!cfg.fixed3d && initialSingle) { singleMode = initialSingle(); draw(); } };
    const gw = globalThis as unknown as { addEventListener?(t: string, f: () => void): void; removeEventListener?(t: string, f: () => void): void };
    gw.addEventListener?.("nodebase:workspace", onMode);
    // Realistic look (the base's rod-field view, stage3d): one InstancedMesh on a transparent WebGL canvas over the 2D canvas; the material values are provisional (no source).
    let realOn = false, rv: RodFieldView | null = null, glCv: (HTMLCanvasElement & { style: Record<string, string> }) | null = null, realNote: { style: Record<string, string>; textContent: string } | null = null;
    const setReal = async (on: boolean) => {
      realOn = on;
      if (on && !rv) {
        const make = await domWidgets().loadRodFieldView?.(); if (!make || !realOn) { realOn = false; realBtn?.update({ on: false }); return; }
        const doc = host.ownerDocument as unknown as Document; glCv = doc.createElement("canvas") as never;
        const gs = (glCv as unknown as { style: Record<string, string> }).style; gs.position = "absolute"; gs.left = "0"; gs.top = "0"; gs.pointerEvents = "none"; gs.display = "block";
        (host as unknown as { insertBefore(a: unknown, b: unknown): void }).insertBefore(glCv, cv as unknown);
        try { rv = make({ canvas: glCv, width: cv.width, height: cv.height, material: { color: 0xc26a00, roughness: 0.45, metalness: 0, opacity: 1 } }) as RodFieldView; } catch { rv = null; realOn = false; (glCv as unknown as { remove(): void } | null)?.remove(); glCv = null; }
        const note = doc.createElement("div") as unknown as { style: Record<string, string>; textContent: string }; note.style.position = "absolute"; note.style.left = "8px"; note.style.bottom = "22px"; note.style.fontSize = "11px"; note.style.color = "#c26a00"; note.style.pointerEvents = "none";
        note.textContent = "材質は仮（出典なし） / material is provisional (no source)"; (host as unknown as { appendChild(c: unknown): void }).appendChild(note); realNote = note;
      }
      if (glCv) glCv.style.display = realOn ? "block" : "none"; if (realNote) realNote.style.display = realOn ? "block" : "none";
      realBtn?.update({ on: realOn }); draw();
    };
    function realDraw(d: SwarmData, w: number, h: number) {
      if (!rv || !glCv) return;
      const n = d.x.length, rods = new Array(n), dia = Number((api.getGraph().nodes.find((x) => x.id === nodeId)?.params as Record<string, number> | undefined)?.diaMm ?? 5);
      for (let i = 0; i < n; i++) { const bx = d.tipX[i], by = d.tipY[i]; rods[i] = { base: [d.x[i], d.y[i], d.z[i]], dir: [d.nx[i], d.ny[i], d.nz[i]], bendDeg: ((2 * Math.hypot(bx, by)) / REAL_LEN_MM) * (180 / Math.PI), bendAzDeg: Math.atan2(by, bx) * (180 / Math.PI), segments: 4 }; }
      rv.resize(w, h); rv.setRods(rods, { length: VIEW_LEN, diameter: (VIEW_LEN * dia) / REAL_LEN_MM }); rv.setView(ctl.state()); rv.render();
    }
    function draw() {
      gizmo?.update();
      for (const sb of shapeBtns) sb.b.update({ on: curShape() === sb.id });
      srcBtn?.update({ on: Number((api.getGraph().nodes.find((n) => n.id === "show.src")?.params as Record<string, number> | undefined)?.sel ?? 0) >= 0.5 });
      const r = host.getBoundingClientRect(), w = Math.max(100, Math.floor(r.width)), h = Math.max(100, Math.floor(r.height));
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; cv.style.width = `${w}px`; cv.style.height = `${h}px`; }
      const g = cv.getContext("2d"); if (!g) return; g.clearRect(0, 0, w, h);
      if (singleMode) { drawSingle(g, api, w, h, v2); (g as unknown as { setTransform?(...a: number[]): void }).setTransform?.(1, 0, 0, 1, 0, 0); return; }
      const d = readSwarm(api, nodeId); if (!d) { g.fillStyle = "#888"; g.font = "12px sans-serif"; g.fillText("— actuator.swarm (id: swarm)", 12, 20); return; }
      if (!fitted) { fitted = true; ctl.set(homeView(d, w / h)); } if (realOn && rv) { realDraw(d, w, h); g.fillStyle = "#888"; g.font = "11px sans-serif"; g.fillText(`${d.x.length}`, 8, h - 8); return; } const { lines, bend } = projectSwarmView(d, ctl.state(), w, h); gizmo?.update();
      let lw = 1;
      if (thick && bend.length) { let sum = 0; for (let i = 0; i < bend.length; i++) sum += Math.hypot(lines[i * 4 + 2] - lines[i * 4], lines[i * 4 + 3] - lines[i * 4 + 1]); const dia = Number((api.getGraph().nodes.find((n) => n.id === nodeId)?.params as Record<string, number> | undefined)?.diaMm ?? 5); lw = Math.max(1, (sum / bend.length) * (dia / REAL_LEN_MM)); } // diameter on the screen = mean projected length x (diameter / length)
      g.lineWidth = lw; (g as unknown as { lineCap: string }).lineCap = thick ? "round" : "butt";
      for (let b = 0; b < 4; b++) { // 4 colour steps by bend, so the canvas state is changed only 4 times
        g.strokeStyle = `hsl(${210 - b * 55},75%,${60 - b * 4}%)`; g.beginPath();
        for (let i = 0; i < bend.length; i++) if (Math.min(3, Math.floor(bend[i] * 4)) === b) { g.moveTo(lines[i * 4], lines[i * 4 + 1]); g.lineTo(lines[i * 4 + 2], lines[i * 4 + 3]); }
        g.stroke();
      }
      g.fillStyle = "#888"; g.font = "11px sans-serif"; g.fillText(`${bend.length}`, 8, h - 8);
      if (driverMismatch(api, nodeId)) { g.fillStyle = "#e6a23c"; g.fillText("⚠ drive 本数が swarm と違う / driver count differs from the swarm (wave4 count/cols/surface)", 8, 16); }
    }
    redraw = draw;
    const off = api.on((e) => { if (e.type === "tick") { draw(); return; } if (e.type === "graphChanged" && !pending) { pending = true; (globalThis as unknown as { requestAnimationFrame(f: () => void): void }).requestAnimationFrame(() => { pending = false; draw(); }); } }, { tick: true });
    draw();
    return () => { gw.removeEventListener?.("nodebase:workspace", onMode); off(); rv?.dispose(); (glCv as unknown as { remove(): void } | null)?.remove(); realNote && (realNote as unknown as { remove(): void }).remove(); stopResize(); ctl.dispose(); gizmo?.dispose(); fs.dispose(); if (fsCtl === fs) fsCtl = null; if (redraw === draw) redraw = null; };
  },
};
}
export const swarmViewPanel: PanelDef = makeSwarmView({ id: "actuator.view", title: "Swarm", icon: "▦", fixed3d: false });
/** Always the 3D swarm (orbit, zoom, pan, Home), whatever the mode: the Unit layout shows it next to the single-unit Swarm view. */
export const swarm3dPanel: PanelDef = makeSwarmView({ id: "actuator.view3d", title: "Swarm 3D", icon: "▦", fixed3d: true });
