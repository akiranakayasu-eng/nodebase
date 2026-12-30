// B の 3D 表示: シリコンチューブ（輪切りの輪）と SMA 線 4 本（E/N/W/S、縮みで赤）を、基盤の標準カメラ（ドラッグで回転、ホイールで拡大、ダブルクリックで Home、F で全画面）で見る。
// 駆動は Tube × SMA パネルのスライダーと共有。幾何だけ（剛性・摩擦・熱は含まない）。
// B in 3D: tube rings and the four SMA wires (red when contracted), with the base's standard camera. The drive is shared with the Tube × SMA panel sliders. Geometry only.
import type { PanelApi, PanelDef } from "../../core/src";
import { attachFullscreen, attachViewport3D, frameView, projectView, type FullscreenControl, type OrbitState, type SelectionBounds, type ViewState, type ViewportElement } from "@nodebase/ui-model";
import { UnitDesignController } from "./unitdesign";
import { tubeBend, tubePoints3D, chainBend, applyFrame } from "./tubebend";
import { maskRows } from "./wiremask";
import { tubeRows, onTubeDrive } from "./tubesim";
import { driveSource, NODE_MAX } from "./drivegraph";
import { domWidgets } from "./widgets";

export const HOME_TUBE_CAM: OrbitState = { yawDeg: -34, pitchDeg: 14, distance: 1.7, target: [0, 0.45, 0] };

interface Ctx2D { clearRect(x: number, y: number, w: number, h: number): void; beginPath(): void; moveTo(x: number, y: number): void; lineTo(x: number, y: number): void; stroke(): void; fillText(t: string, x: number, y: number): void; strokeStyle: string; fillStyle: string; lineWidth: number; font: string }
interface CanvasEl { width: number; height: number; style: Record<string, string>; getContext(k: "2d"): Ctx2D | null; addEventListener(t: string, f: (e: never) => void, o?: unknown): void; getBoundingClientRect(): { width: number; height: number } }
interface Host { ownerDocument: { createElement(tag: string): unknown }; appendChild(c: unknown): unknown; getBoundingClientRect(): { width: number; height: number } }
let fsCtl: FullscreenControl | null = null;

/** Project a mm point (x East, y up, z North) with the camera; the tube length is the unit. */
/** The standard viewport (ui-core): the chain is drawn in units of its own length, so the whole tube is a sphere about [0, 0.5, 0]. */
export const TUBE_FOV = 35;
export const TUBE_BOUNDS: SelectionBounds = { center: [0, 0.5, 0], radius: 0.8 };
export const TUBE_HOME: ViewState = frameView({ yawDeg: 30, pitchDeg: 14, distance: 1, target: [0, 0.5, 0], ortho: false }, TUBE_BOUNDS, TUBE_FOV);
export function projectTubeView(pt: number[], lenMm: number, view: ViewState, w: number, h: number): [number, number] {
  const p = projectView(view, TUBE_FOV, w, h, [pt[0] / lenMm, pt[1] / lenMm, pt[2] / lenMm]); return p ? [p.x, p.y] : [-1e6, -1e6];
}
export function projectTubePoint(pt: number[], lenMm: number, cam: OrbitState, w: number, h: number): [number, number] {
  const yo = (-cam.yawDeg * Math.PI) / 180, po = (cam.pitchDeg * Math.PI) / 180, cy = Math.cos(yo), sy = Math.sin(yo), cp = Math.cos(po), sp = Math.sin(po), s = (Math.min(w, h) * 1.1) / cam.distance;
  const X = pt[0] / lenMm - cam.target[0], Y = pt[1] / lenMm - cam.target[1], Z = pt[2] / lenMm - cam.target[2], x1 = X * cy + Z * sy, z1 = -X * sy + Z * cy, y1 = Y * cp - z1 * sp;
  return [w / 2 + x1 * s, h / 2 - y1 * s];
}

export const tube3dPanel: PanelDef = {
  id: "actuator.tube3d",
  title: "Tube 3D",
  icon: "◍",
  slot: "own",
  minSize: { w: 240, h: 200 },
  maxInstances: 1,
  actions() { return fsCtl?.supported() ? [{ id: "fullscreen", icon: "⛶", ja: "フルスクリーン（F、Esc で戻る）", en: "Full screen (F; Esc leaves)", pressed: fsCtl.on(), run() { fsCtl?.toggle(); } }] : []; },
  mount(container, api: PanelApi) {
    const host = container as unknown as Host, ctl = new UnitDesignController(api);
    const hs = (host as unknown as { style?: Record<string, string> }).style; if (hs) { hs.height = "100%"; hs.minHeight = "0"; hs.position = "relative"; hs.overflow = "hidden"; } // fill the panel (the canvas was only 150 px tall)
    const cv = host.ownerDocument.createElement("canvas") as CanvasEl; cv.style.display = "block"; host.appendChild(cv);
    const el = { style: cv.style as unknown as Record<string, string>, get clientHeight() { return cv.height; }, addEventListener: (t: string, f: (e: never) => void, o?: unknown) => cv.addEventListener(t, f as never, o), removeEventListener: (t: string, f: (e: never) => void) => (cv as unknown as { removeEventListener(t: string, f: unknown): void }).removeEventListener(t, f), setPointerCapture: () => {}, getBoundingClientRect: () => (cv as unknown as { getBoundingClientRect(): unknown }).getBoundingClientRect() } as unknown as ViewportElement;
    const fs = attachFullscreen(host as never, { onChange: () => draw() }); fsCtl = fs;
    const cam = attachViewport3D(el, { home: TUBE_HOME, bounds: () => ({ ...TUBE_BOUNDS, radius: TUBE_BOUNDS.radius / Math.min(1, Math.max(0.2, cv.width / Math.max(1, cv.height))) }), onChange: () => draw(), fovDeg: TUBE_FOV, distanceMin: 0.05, distanceMax: 60 });
    let fitted = false;
    const gizmo = domWidgets().domViewGizmo?.(cam, { fit: true, corner: true }); if (gizmo) host.appendChild(gizmo.el);
    for (const t of ["pointermove", "pointerup", "wheel"]) cv.addEventListener(t, (() => draw()) as never, { passive: true });
    const stopResize = domWidgets().onPanelResize(host, () => draw());
    // With the sliders at 0 and no clip playing, follow the drive that really moves the unit (the node graph), so the 3D tube shows what the Swarm shows.
    // The Swarm shows the drive after the wire's rise / return time constants and the mechanical response (see actuator.swarm); this panel applies the same lags to the live unit drive so both move alike.
    let lagS: number[] = [], lagM: number[] = [], lagT = 0;
    const unitRows = (nSeg: number): [number, number, number, number][] | null => {
      const src = driveSource(api); if (!src) return null;
      const d = api.getOutput(src.from[0], src.from[1]) as Float32Array | undefined; if (!d || d.length < nSeg * 4) return null;
      const v = ctl.values(), now = Date.now() / 1000, dt = lagT ? Math.min(0.2, now - lagT) : 0; lagT = now;
      if (lagS.length !== nSeg * 4) { lagS = new Array(nSeg * 4).fill(0); lagM = new Array(nSeg * 4).fill(0); }
      const k = (tau: number) => (tau <= 1e-6 ? 1 : 1 - Math.exp(-dt / tau));
      for (let i = 0; i < nSeg * 4; i++) { const u = d[i], tau = u > lagS[i] ? v.tauOn : v.tauOff; lagS[i] += (u - lagS[i]) * k(tau); lagM[i] += (lagS[i] - lagM[i]) * k(v.tauMech); }
      const rows = Array.from({ length: nSeg }, (_, i): [number, number, number, number] => [lagM[i * 4], lagM[i * 4 + 1], lagM[i * 4 + 2], lagM[i * 4 + 3]]);
      return rows.every((r) => r.every((x) => x < 0.002)) && d.every((x) => x === 0) ? null : rows;
    };
    function draw() {
      gizmo?.update();
      const r = host.getBoundingClientRect(), w = Math.max(100, Math.floor(r.width)), h = Math.max(100, Math.floor(r.height));
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; cv.style.width = `${w}px`; cv.style.height = `${h}px`; }
      const g = cv.getContext("2d"); if (!g) return; g.clearRect(0, 0, w, h);
      if (!fitted) { fitted = true; cam.fit(); } // the first draw knows the real panel size: frame the whole tube (the Fit button does the same)
      const v = ctl.values(), c = cam.state(), L = v.segLenMm;
      const nSeg = Math.max(1, Math.min(3, Math.round(v.segments))), base = { lengthMm: L, wireOffsetMm: v.wireOffsetMm, epsPct: v.epsPct }, sl = tubeRows(nSeg), liveRows = sl.every((d) => d.every((x) => x === 0)) ? unitRows(nSeg) : null, drives = liveRows ? maskRows(liveRows) : sl, chain = chainBend(base, drives);
      const poly = (line: number[][], style: string, lw: number) => { g.strokeStyle = style; g.lineWidth = lw; g.beginPath(); line.forEach((p, i) => { const [x, y] = projectTubeView(p, L * nSeg, c, w, h); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke(); };
      // floor cross at the base, then for each segment its rings and wires (placed by the chain frames), then the centre line
      poly([[-L * 0.3, 0, 0], [L * 0.3, 0, 0]], "#666", 1); poly([[0, 0, -L * 0.3], [0, 0, L * 0.3]], "#666", 1);
      drives.forEach((d, si) => {
        const o = tubeBend({ ...base, drive: d }), pts = tubePoints3D({ ...base, diaMm: v.diaMm, drive: d }, 12, 20, 28), f = chain.starts[si];
        for (const ring of pts.rings) poly(ring.map((q) => applyFrame(f, q)), "rgba(120,170,255,0.45)", 1);
        pts.wires.forEach((wire, i) => poly(wire.map((q) => applyFrame(f, q)), o.strainPct[i] > 0.01 ? `hsl(${10 - 10 * (o.strainPct[i] / Math.max(v.epsPct, 1e-6))},85%,55%)` : "#999", 2));
      });
      poly(chain.centre, "rgba(255,255,255,0.35)", 1);
      // same ruler as the Swarm 2D view: ± the Swarm unit's max bend (orange = provisional, no source), and the two tips side by side
      const mmMax = NODE_MAX(api, driveSource(api)?.swarm), d0 = liveRows ? drives[0] : undefined; // the masked drive (an OFF wire counts as 0)
      poly([[mmMax, 0, 0], [mmMax, L * nSeg, 0]], "rgba(194,106,0,0.7)", 1); poly([[-mmMax, 0, 0], [-mmMax, L * nSeg, 0]], "rgba(194,106,0,0.7)", 1);
      g.fillStyle = "#c26a00"; g.fillText(`ものさし ± ${mmMax.toFixed(0)} mm = Swarm の最大曲げ（仮・出典なし） / ruler ± ${mmMax.toFixed(0)} mm = Swarm max bend (provisional)`, 8, 60);
      if (d0) { const sw = mmMax * (d0[0] - d0[2]); g.fillText(`Swarm 先端 E–W ${sw.toFixed(1)} mm ↔ Tube 先端 ${chain.tipDistMm.toFixed(1)} mm（幾何・差あり） / Swarm tip vs Tube tip (geometry; they differ)`, 8, 74); }
      g.fillStyle = "#888";
      g.fillStyle = "#888"; g.font = "11px sans-serif";
      g.fillText(`⌀ ${v.diaMm.toFixed(1)} mm · L ${L.toFixed(0)} mm · ${nSeg} seg · Σ${chain.totalAngleDeg.toFixed(0)}° · tip ${chain.tipDistMm.toFixed(1)} / ${chain.tipHeightMm.toFixed(1)} mm`, 8, h - 8);
      g.fillText("E→ (x) · N (z) · ↑", 8, 16);
      if (liveRows) g.fillText("駆動の元: ユニットのドライブ（ノード） / source: the unit's drive (node)", 8, 32);
      else g.fillText("駆動の元: Tube × SMA のスライダー / Poses の再生 / source: Tube × SMA sliders or a playing Poses clip", 8, 32);
      if (drives.every((d) => d.every((x) => x === 0))) g.fillText("駆動 0: スライダーを動かすか Poses を再生 / drive 0: move the sliders or play Poses", 8, 46);
    }
    const offDrive = onTubeDrive(draw);
    const off = api.on((e) => { if (e.type === "graphChanged" || e.type === "tick") draw(); }, { tick: true });
    draw();
    return () => { off(); offDrive(); stopResize(); cam.dispose(); gizmo?.dispose(); fs.dispose(); if (fsCtl === fs) fsCtl = null; };
  },
};
