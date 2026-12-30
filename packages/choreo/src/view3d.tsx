// The Choreo 3D view: the skeletons of the takes at the playhead, inside the room, with the floor outline behind the "footprint" number and a trail of the last 2 s.
// The camera is the base's standard one (attachView3D: drag = orbit, wheel = zoom, Shift / right drag = pan, double-click = Home, Shift + double-click or F = full screen); no camera code here.
import { useEffect, useRef, useSyncExternalStore } from "react";
import { attachFullscreen, attachView3D, gizmoControlFor, mountViewGizmo, type FullscreenControl, type View3DControl } from "../../ui-model/src";
import { reactPanel, FullscreenButton, ActionButton, tr } from "../../ui/src";
import { homeCamera, project, sceneAt } from "./scene";
import { choreoState, choreoVersion, subscribeChoreo } from "./store";
import { useState } from "react";

const COLORS = ["#2d8cff", "#ff9f43", "#18b87a", "#9b6bff", "#ff5a4d", "#8a93a3"];
const KIND_ALPHA = { room: 0.35, bone: 1, hull: 0.6, trail: 0.5 } as const;
function View3D() {
  useSyncExternalStore(subscribeChoreo, choreoVersion, choreoVersion);
  const box = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), ctlRef = useRef<View3DControl | null>(null), draw = useRef<() => void>(() => {}), gz = useRef<{ update(): void } | null>(null), gzKey = useRef("");
  const [fs, setFs] = useState<FullscreenControl | null>(null);
  useEffect(() => {
    const el = box.current!, c = cv.current!; const f = attachFullscreen(el as never, { onChange: () => draw.current() }); setFs(f);
    const size = () => Math.min(c.width, c.height) || 400;
    const ctl = attachView3D(c as never, { base: () => { const s = choreoState(); return homeCamera(s.takes, s.room); }, size, onHome: () => draw.current(), fullscreen: f }); ctlRef.current = ctl;
    // Navigation gizmo over the canvas (below the 30 px bar); Fit = back to the framing of the takes.
    const g3 = mountViewGizmo(el, gizmoControlFor(ctl, { onChange: () => draw.current(), size }), { top: "calc(30px + var(--nb-space-2))" }); gz.current = g3;
    for (const t of ["pointermove", "pointerup", "wheel"]) c.addEventListener(t, () => draw.current(), { passive: true });
    const ro = new ResizeObserver(() => draw.current()); ro.observe(el);
    return () => { ro.disconnect(); g3.dispose(); gz.current = null; ctl.dispose(); f.dispose(); ctlRef.current = null; };
  }, []);
  draw.current = () => {
    const c = cv.current, el = box.current; if (!c || !el) return; const r = el.getBoundingClientRect(), w = Math.max(100, Math.floor(r.width)), h = Math.max(100, Math.floor(r.height - 30));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; c.style.width = `${w}px`; c.style.height = `${h}px`; }
    const g = c.getContext("2d"); if (!g) return; g.clearRect(0, 0, w, h);
    const s = choreoState(); const cam = ctlRef.current?.user() ?? homeCamera(s.takes, s.room);
    for (const seg of sceneAt(s.takes, s.cursor, s.room)) {
      const a = project(cam, w, h, seg.a), b = project(cam, w, h, seg.b); g.globalAlpha = KIND_ALPHA[seg.kind]; g.strokeStyle = seg.take < 0 ? "#8a93a3" : COLORS[seg.take % COLORS.length]; g.lineWidth = seg.kind === "bone" ? 2 : 1;
      g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
    }
    g.globalAlpha = 1;
    const k = `${cam.yawDeg}|${cam.pitchDeg}|${cam.distance}|${cam.target.join(",")}`; if (k !== gzKey.current) { gzKey.current = k; gz.current?.update(); }
  };
  useEffect(() => { draw.current(); });
  const s = choreoState();
  return <div ref={box} data-testid="choreo-3d" style={{ position: "relative", display: "flex", flexDirection: "column", height: "100%", minHeight: 0 }}>
    <div style={{ display: "flex", gap: "var(--nb-space-2)", alignItems: "center", height: 30, flex: "0 0 30px" }}>
      <ActionButton testId="choreo-3d-home" title={tr("視点を最初に戻す（ダブルクリックでも）", "Back to the home view (double-click also)")} onClick={() => { ctlRef.current?.reset(); draw.current(); }}>Home</ActionButton>
      <FullscreenButton control={fs} testId="choreo-3d-fullscreen" />
      <span data-testid="choreo-3d-note" style={{ flex: "1 1 0", minWidth: 0, textAlign: "right", color: "var(--nb-muted)", fontSize: "var(--nb-font-1)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
        {s.takes.length ? (s.room ? "" : tr("部屋が未設定: 壁は描きません", "No room set: no walls drawn")) : tr("テイクを読み込むと骨格が出ます", "Load a take to see the skeletons")}</span>
    </div>
    <canvas ref={cv} data-testid="choreo-3d-canvas" style={{ display: "block", flex: "1 1 0", minHeight: 0 }} />
  </div>;
}
export function choreoView3dPanel(o: { id?: string; title?: string } = {}) {
  return reactPanel({ id: o.id ?? "choreo.view3d", title: o.title ?? "3D", icon: "⬚", minSize: { w: 320, h: 260 } }, () => <View3D />);
}
