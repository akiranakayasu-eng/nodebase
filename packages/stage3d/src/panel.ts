// "Stage 3D" panel: a canvas with the physically based view, camera control, view buttons, fixture labels, click-to-select and a display switch.
// App-neutral: the app passes scene() / looks() / selected() / onSelect(); everything else (resize, devicePixelRatio, orbit, labels, picking) is here.
import { attachFullscreen, attachView3D, gizmoControlFor, mountViewGizmo, type FullscreenControl, type View3DControl, type ViewElement } from "@nodebase/ui-model";
import { viewCamera, contentPoints, pickLight, project, type Camera, type StageLook, type StageView, type StageFraming, type StageScene } from "@nodebase/lighting";
import type { PanelDef } from "../../core/src";
import { createStageView3D, type StageView3D } from "./view";
import type { DisplayMode, DisplayOptions, Stage3DScene } from "./plan";

export interface Stage3DPanelOptions {
  id?: string; title?: string;
  /** the room, fixtures (with photometry) and people; called every frame (return the same object while nothing changed) */
  scene(): Stage3DScene;
  /** each fixture's look by id, every frame */
  looks(): Record<string, StageLook | undefined>;
  selected?(): string | null | undefined;
  /** a click on a fixture gives its id; a click on empty floor gives null only when clearOnEmptyClick (Esc always clears) */
  onSelect?(id: string | null): void;
  clearOnEmptyClick?: boolean;
  view?: StageView; framing?: StageFraming;
  /** initial display (default readable) */
  display?: DisplayOptions;
  viewBar?: boolean; fullscreen?: boolean; orbit?: boolean; displayButton?: boolean;
}
// Labels are written "日本語 / English": the UI base translates them to the chosen language (translateDom) when the panel is shown inside an app.
const VIEWS: [StageView, string][] = [["home", "ホーム / Home"], ["top", "上 / Top"], ["front", "正面 / Front"], ["side", "側面 / Side"]];
const btnCss = "font:inherit;font-size:var(--nb-font-1,0.75rem);padding:0;cursor:pointer;color:var(--nb-fg,#ddd);background:var(--nb-panel,#1a1d21);border:var(--nb-border-w,1px) solid var(--nb-line,#333a44);border-radius:var(--nb-radius,3px);height:var(--nb-ctl-h,1.5rem);";

/** Scene-form 3D stage panel on three.js. Buttons float over the picture at fixed sizes, so nothing moves when the view or display changes. */
export function stage3dPanel(o: Stage3DPanelOptions): PanelDef {
  return {
    id: o.id ?? "stage3d.view", title: o.title ?? "Stage 3D", icon: "◉", slot: "side", minSize: { w: 240, h: 200 },
    mount(container) {
      const host = container as unknown as HTMLElement, doc = host.ownerDocument;
      const wrap = doc.createElement("div"); wrap.style.cssText = "position:relative;width:100%;height:100%;overflow:hidden;background:var(--nb-view-bg,var(--uw-field,#0b0d10))"; wrap.setAttribute("data-testid", "stage3d");
      const canvas = doc.createElement("canvas"); canvas.style.cssText = "width:100%;height:100%;display:block;touch-action:none"; canvas.setAttribute("data-testid", "stage-canvas"); wrap.appendChild(canvas);
      const labels = doc.createElement("div"); labels.style.cssText = "position:absolute;inset:0;pointer-events:none;overflow:hidden"; wrap.appendChild(labels);
      host.appendChild(wrap);
      let view: StageView = o.view ?? "home", mode: DisplayMode = o.display?.mode ?? "readable", ctl: View3DControl | null = null, fs: FullscreenControl | null = null;
      const mk = (txt: string, testid: string, css: string, click: () => void) => { const b = doc.createElement("button"); b.type = "button"; b.textContent = txt; b.setAttribute("data-testid", testid); b.style.cssText = btnCss + css; b.addEventListener("click", click); wrap.appendChild(b); return b; };
      const viewBtns = new Map<StageView, HTMLButtonElement>();
      let shown: StageView | null = view; const mark = (on: StageView | null = view) => { shown = on; for (const [k, b] of viewBtns) { b.setAttribute("aria-pressed", k === on ? "true" : "false"); b.style.background = k === on ? "color-mix(in srgb, var(--nb-fg,#ddd) 16%, var(--nb-panel,#1a1d21))" : "var(--nb-panel,#1a1d21)"; } };
      if (o.viewBar !== false) VIEWS.forEach(([v, label], i) => { viewBtns.set(v, mk(label, `stage-view-${v}`, `position:absolute;top:0.25rem;left:${0.25 + i * 3.375}rem;width:3.25rem;`, () => { view = v; ctl?.reset(); mark(); })); });
      mark();
      let dispBtn: HTMLButtonElement | null = null; const dispLabel = () => (mode === "readable" ? "見やすさ / Readable" : "物理 / Physical");
      if (o.displayButton !== false) dispBtn = mk(dispLabel(), "stage-display", "position:absolute;bottom:0.25rem;left:0.25rem;width:5rem;", () => { mode = mode === "readable" ? "physical" : "readable"; dispBtn!.textContent = dispLabel(); dispBtn!.setAttribute("aria-pressed", mode === "physical" ? "true" : "false"); });
      dispBtn?.setAttribute("title", "見やすさ: 自動露出で明かりの溜まりと形が読める。物理: 固定の EV のカメラ（写真に写る見え方）。 / Readable: auto exposure so pools and shapes can be read. Physical: a camera at a fixed EV (what a photo shows).");
      if (o.fullscreen !== false) { fs = attachFullscreen(wrap as never, { onChange: (on) => fsBtn?.setAttribute("aria-pressed", on ? "true" : "false") }); var fsBtn: HTMLButtonElement | undefined; if (fs.supported()) { fsBtn = mk("\u26F6", "stage-fullscreen", "position:absolute;top:0.25rem;right:0.25rem;width:var(--nb-ctl-h,1.5rem);", () => fs!.toggle()); fsBtn.setAttribute("title", "全画面（F、Esc で戻る） / Full screen (F; Esc leaves)"); } }

      let cam: Camera | null = null, last: Stage3DScene | null = null, fit: { key: string; cam: Camera } | null = null, sceneKey = "", sceneObj: Stage3DScene | null = null, handle = 0, dead = false, warned = false, size = "";
      const v3: StageView3D = createStageView3D({ canvas, width: 320, height: 240, display: { mode, ...o.display } });
      if (o.onSelect) {
        canvas.style.cursor = "pointer"; canvas.tabIndex = 0;
        canvas.addEventListener("click", (e) => { if (ctl?.consumeMoved()) return; if (!last || !cam) return; const r = canvas.getBoundingClientRect(); const k = r.width ? cam.width / r.width : 1; const hit = pickLight(last as unknown as StageScene, cam, (e.clientX - r.left) * k, (e.clientY - r.top) * k); if (hit) o.onSelect!(hit); else if (o.clearOnEmptyClick) o.onSelect!(null); });
        canvas.addEventListener("keydown", (e) => { if (e.key === "Escape") o.onSelect!(null); });
      }
      if (o.orbit !== false) ctl = attachView3D(canvas as unknown as ViewElement, { base: () => (cam ? { yawDeg: cam.yawDeg, pitchDeg: cam.pitchDeg, distance: cam.distance, target: [...(cam.target ?? [0, 0, 0])] as [number, number, number] } : null), size: () => (cam ? Math.min(cam.width, cam.height) : 300), onHome: () => { view = "home"; mark(); }, cursor: !o.onSelect, fullscreen: fs ?? undefined });
      // Navigation gizmo (axis balls, zoom / pan handles, Fit = back to the framing of this view); redrawn only when the camera changed.
      const gz = ctl ? mountViewGizmo(wrap, gizmoControlFor(ctl, { onChange: () => {}, size: () => (cam ? Math.min(cam.width, cam.height) : 300) }), { right: "calc(var(--nb-ctl-h, 1.5rem) + 0.5rem)" }) : null; let gzKey = "";
      const labelEls = new Map<string, HTMLDivElement>(); let ring: HTMLDivElement | null = null;
      const drawLabels = (scene: Stage3DScene, c: Camera) => {
        const lm = scene.labels ?? "both", seen = new Set<string>(); const placed: { x: number; y: number; w: number; h: number }[] = [];
        for (const l of scene.lights) {
          const p = project(l.position, c); if (!p) continue; seen.add(l.id); const sel = scene.selected === l.id;
          const txt = lm === "none" ? "" : [lm !== "name" && l.number !== undefined ? String(l.number) : "", lm !== "number" ? l.name ?? "" : ""].filter(Boolean).join(" ");
          let el = labelEls.get(l.id); if (!el) { el = doc.createElement("div"); el.style.cssText = "position:absolute;white-space:nowrap;font:12px system-ui,sans-serif;text-shadow:0 0 3px #0e1117,0 0 3px #0e1117,0 0 3px #0e1117"; labels.appendChild(el); labelEls.set(l.id, el); }
          el.textContent = txt; el.style.fontWeight = sel ? "700" : "400"; el.style.color = sel ? "#4aa3ff" : "#e4e9f2";
          let lx = p.x + 10, ly = p.y - 7; const bw = txt.length * 7 + 4, bh = 14;
          if (txt) { for (let k = 0; k < 12 && placed.some((b) => lx < b.x + b.w && lx + bw > b.x && ly < b.y + b.h && ly + bh > b.y); k++) ly += bh; placed.push({ x: lx, y: ly, w: bw, h: bh }); }
          el.style.left = `${lx}px`; el.style.top = `${ly}px`; el.style.display = txt ? "block" : "none";
          if (sel) { if (!ring) { ring = doc.createElement("div"); ring.style.cssText = "position:absolute;width:22px;height:22px;border:3px solid #4aa3ff;border-radius:50%;box-sizing:border-box"; labels.appendChild(ring); } ring.style.display = "block"; ring.style.left = `${p.x - 11}px`; ring.style.top = `${p.y - 11}px`; }
        }
        for (const [id, el] of labelEls) if (!seen.has(id)) { el.remove(); labelEls.delete(id); }
        if (ring && !scene.lights.some((l) => scene.selected === l.id)) ring.style.display = "none";
      };
      const frame = () => {
        if (dead) return;
        try {
          const w = Math.max(2, Math.floor(wrap.clientWidth || 320)), h = Math.max(2, Math.floor(wrap.clientHeight || 240)), dpr = Math.min(3, Math.max(1, globalThis.devicePixelRatio ?? 1));
          if (size !== `${w}x${h}x${dpr}`) { size = `${w}x${h}x${dpr}`; v3.resize(w, h, dpr); v3.setFov((2 * Math.atan(h / (2 * Math.min(w, h) * 1.1)) * 180) / Math.PI); } // the same field of view as the 2D projection, so labels and picking line up
          const base = o.scene(), scene: Stage3DScene = o.selected ? { ...base, selected: o.selected() ?? null } : base; last = scene;
          if (base !== sceneObj) { const key = JSON.stringify({ r: base.room, l: base.lights, p: base.people }); sceneObj = base; if (key !== sceneKey) { sceneKey = key; v3.setScene(base); } }
          v3.setLooks(o.looks()); v3.setDisplay({ mode });
          const fkey = `${view}|${base.room.width}x${base.room.depth}x${base.room.height}|${base.lights.map((l) => l.id).join(",")}|${(base.people ?? []).length}|${w}x${h}`;
          if (!fit || fit.key !== fkey) fit = { key: fkey, cam: viewCamera(view, base.room, w, h, (o.framing ?? "content") === "content" ? contentPoints(base as unknown as StageScene) : undefined) };
          cam = fit.cam; const user = ctl?.user(); const want = user ? null : view; if (want !== shown) mark(want); if (user) cam = { ...cam, yawDeg: user.yawDeg, pitchDeg: user.pitchDeg, distance: user.distance, target: user.target };
          v3.setCamera({ yawDeg: cam.yawDeg, pitchDeg: cam.pitchDeg, distance: cam.distance, target: [...(cam.target ?? [0, 0, 0])] as [number, number, number] });
          v3.render(); drawLabels(scene, cam);
          const gk = `${cam.yawDeg}|${cam.pitchDeg}|${cam.distance}|${(cam.target ?? []).join(",")}`; if (gk !== gzKey) { gzKey = gk; gz?.update(); }
        } catch (e) { if (!warned) { warned = true; console.warn("stage3d frame failed", e); } }
        handle = globalThis.requestAnimationFrame ? globalThis.requestAnimationFrame(frame) : 0;
      };
      frame();
      return () => { dead = true; gz?.dispose(); ctl?.dispose(); fs?.dispose(); if (handle) globalThis.cancelAnimationFrame?.(handle); v3.dispose(); wrap.remove(); };
    },
  };
}
