import { attachFullscreen, attachView3D, gizmoControlFor, mountViewGizmo, type FullscreenControl, type View3DControl, type ViewElement } from "@nodebase/ui-model";
import type { PanelApi, PanelDef } from "../../core/src";
import { beamState } from "./beam";
import { fixtureModes, decodeSlots } from "./modes";
import { defaultCamera, drawStage, type Ctx2D, type StageFixture } from "./stage";

/** Fixtures in the graph, with their position (node params x/h/z) and their beam decoded from the node's slot output. */
export function collectFixtures(api: PanelApi): StageFixture[] {
  const out: StageFixture[] = [];
  for (const n of api.getGraph().nodes) {
    const mode = fixtureModes.get(n.type);
    if (!mode) continue;
    const slots = api.getOutput(n.id, "slots");
    if (!(slots instanceof Uint8Array)) continue;
    const num = (k: string, d: number) => { const v = Number((n.params as Record<string, unknown>)[k]); return Number.isFinite(v) ? v : d; };
    out.push({ id: n.id, position: [num("x", 0), num("h", 3), num("z", 0)], beam: beamState(mode, decodeSlots(mode, slots)) });
  }
  return out;
}

interface CanvasEl { width: number; height: number; getContext(t: "2d"): Ctx2D | null; style: { width: string; height: string; display: string; cursor?: string; touchAction?: string }; setAttribute(k: string, v: string): void }
interface HostEl { clientWidth?: number; clientHeight?: number; appendChild(c: unknown): unknown; ownerDocument: { createElement(tag: "canvas"): CanvasEl } }
type Raf = (cb: () => void) => number;

/** "Stage" panel: a simple 3D view of the fixtures (position from node params, beam from the slots they output). */
export const stagePanel: PanelDef = {
  id: "lighting.stage", title: "Stage 3D", icon: "◉", slot: "side", minSize: { w: 240, h: 200 },
  mount(container, api) {
    const host = container as HostEl;
    const canvas = host.ownerDocument.createElement("canvas");
    canvas.style.width = "100%"; canvas.style.height = "100%"; canvas.style.display = "block";
    canvas.setAttribute("data-testid", "stage-canvas");
    host.appendChild(canvas);
    const g = globalThis as unknown as { requestAnimationFrame?: Raf; cancelAnimationFrame?: (n: number) => void };
    let handle = 0; let dead = false;
    const frame = () => {
      if (dead) return;
      const w = Math.max(2, Math.floor(host.clientWidth ?? 320)), h = Math.max(2, Math.floor(host.clientHeight ?? 240)); // the bitmap keeps the box's own aspect (no minimum that would stretch it)
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (ctx) drawStage(ctx, collectFixtures(api), defaultCamera(w, h));
      handle = g.requestAnimationFrame ? g.requestAnimationFrame(frame) : 0;
    };
    frame();
    return () => { dead = true; if (handle && g.cancelAnimationFrame) g.cancelAnimationFrame(handle); };
  },
};

// ---- the scene form: the app lays out fixtures, room, people and haze, and gives each fixture's look every frame ----
import { drawStageScene, viewCamera, contentPoints, pickLight, defaultRoom, type StageScene, type StageLook, type StageView, type StageFraming } from "./stageScene";

export interface StagePanelOptions {
  id?: string; title?: string;
  /** The fixtures, room, people and haze. Called every frame (return the same object while nothing changed). Default: the fixtures found in the graph in a default room. */
  scene?(api: PanelApi): StageScene;
  /** The look (intensity, colour) of each fixture by id, every frame. Default: decoded from the graph's slot outputs. */
  looks?(api: PanelApi): Record<string, StageLook | undefined>;
  view?: StageView;
  /** What the first picture frames: "content" (default) = the fixtures, their beams and the people; "room" = the whole room. */
  framing?: StageFraming;
  /** The selected fixture id (drawn with a ring); called every frame. */
  selected?(api: PanelApi): string | null | undefined;
  /** A click on a fixture gives its id; a click on empty floor gives null. */
  onSelect?(id: string | null, api: PanelApi): void;
  /** A click on empty floor clears the selection (default false: it leaves the selection alone, so a stray click or the end of a drag never changes what is selected; Esc clears). */
  clearOnEmptyClick?: boolean;
  /** Show the view buttons (Home / Top / Front / Side) over the picture (default true). */
  viewBar?: boolean;
  /** Full screen of the picture (default true): a button at the top right, the key F over the picture, Shift + double-click, and the menu command of the UI base. Esc leaves. */
  fullscreen?: boolean;
  /** Camera control on the picture (default true): drag = orbit (down to looking up from below), wheel / pinch = zoom, Shift-drag / middle button / two fingers = pan, double-click = back to Home. A view button also returns to its fixed view. */
  orbit?: boolean;
}
export { orbitBy, zoomBy, panBy, PITCH_LIMIT, DIST_MIN, DIST_MAX } from "@nodebase/ui-model";
export type { OrbitState } from "@nodebase/ui-model";
const VIEWS: [StageView, string][] = [["home", "Home"], ["top", "Top"], ["front", "Front"], ["side", "Side"]];
type Styled = { style: Record<string, string>; setAttribute(k: string, v: string): void; appendChild(c: unknown): unknown; textContent: string | null; addEventListener?(t: string, f: () => void): void };

/** Scene-form "Stage" panel. The view buttons float at the top left over the picture, with a fixed size, so nothing moves when the view changes. */
export function createStagePanel(o: StagePanelOptions = {}): PanelDef {
  return {
    id: o.id ?? "lighting.stage3d", title: o.title ?? "Stage 3D", icon: "◉", slot: "side", minSize: { w: 240, h: 200 },
    mount(container, api) {
      const host = container as HostEl & { style?: Record<string, string> };
      const doc = host.ownerDocument as unknown as { createElement(t: string): Styled & CanvasEl };
      const wrap = doc.createElement("div"); Object.assign(wrap.style, { position: "relative", width: "100%", height: "100%", overflow: "hidden" }); wrap.setAttribute("data-testid", "stage3d");
      const canvas = doc.createElement("canvas") as unknown as CanvasEl & Styled; Object.assign(canvas.style, { width: "100%", height: "100%", display: "block" }); canvas.setAttribute("data-testid", "stage-canvas");
      wrap.appendChild(canvas); host.appendChild(wrap);
      let fs: FullscreenControl | null = null;
      if (o.fullscreen !== false) {
        fs = attachFullscreen(wrap as never, { onChange: (on) => { fsBtn?.setAttribute("aria-pressed", on ? "true" : "false"); } }); let fsBtn: Styled | null = null;
        if (fs.supported()) {
          const b = doc.createElement("button") as unknown as Styled; fsBtn = b; b.textContent = "\u26F6"; b.setAttribute("type", "button"); b.setAttribute("data-testid", "stage-fullscreen"); b.setAttribute("aria-pressed", "false");
          b.setAttribute("aria-label", "Full screen (F; Esc leaves)"); b.setAttribute("title", "Full screen (F; Esc leaves)");
          Object.assign(b.style, { position: "absolute", top: "0.25rem", right: "0.25rem", width: "var(--nb-ctl-h, 1.5rem)", height: "var(--nb-ctl-h, 1.5rem)", font: "inherit", padding: "0", cursor: "pointer", color: "var(--nb-fg, #ddd)", background: "var(--nb-panel, #1a1d21)", border: "var(--nb-border-w, 1px) solid var(--nb-line, #333a44)", borderRadius: "var(--nb-radius-sm, 3px)" });
          b.addEventListener?.("click", () => fs!.toggle()); wrap.appendChild(b);
        }
      }
      let view: StageView = o.view ?? "home";
      const btns = new Map<StageView, Styled>(); let markAll = () => {};
      if (o.viewBar !== false) {
        const bar = doc.createElement("div"); Object.assign(bar.style, { position: "absolute", top: "0.25rem", left: "0.25rem", display: "flex", gap: "0.125rem" }); bar.setAttribute("data-testid", "stage-view-bar");
        for (const [v, label] of VIEWS) {
          const b = doc.createElement("button") as unknown as Styled; b.textContent = label; b.setAttribute("type", "button"); b.setAttribute("data-testid", `stage-view-${v}`);
          Object.assign(b.style, { width: "3.25rem", height: "var(--nb-ctl-h, 1.5rem)", font: "inherit", fontSize: "var(--nb-font-1, 0.75rem)", padding: "0", cursor: "pointer", color: "var(--nb-fg, #ddd)", background: "var(--nb-panel, #1a1d21)", border: "var(--nb-border-w, 1px) solid var(--nb-line, #333a44)", borderRadius: "var(--nb-radius-sm, 0.25rem)" });
          const mark = () => { for (const [k, el] of btns) { el.setAttribute("aria-pressed", k === view ? "true" : "false"); el.style.background = k === view ? "color-mix(in srgb, var(--nb-fg, #ddd) 16%, var(--nb-panel, #1a1d21))" : "var(--nb-panel, #1a1d21)"; } };
          markAll = mark; b.addEventListener?.("click", () => { view = v; ctl?.reset(); mark(); }); btns.set(v, b); bar.appendChild(b);
        }
        for (const [k, el] of btns) el.setAttribute("aria-pressed", k === view ? "true" : "false");
        wrap.appendChild(bar);
      }
      const g = globalThis as unknown as { requestAnimationFrame?: Raf; cancelAnimationFrame?: (n: number) => void };
      let handle = 0; let dead = false; let last: StageScene | null = null; let cam: import("./stage").Camera | null = null;  let warned = false; let fit: { key: string; cam: import("./stage").Camera } | null = null;
      if (o.onSelect) {
        const cv = canvas as unknown as { addEventListener?(t: string, f: (e: { clientX: number; clientY: number }) => void): void; getBoundingClientRect?(): { left: number; top: number; width: number; height: number } };
        cv.addEventListener?.("click", (e) => { if (ctl?.consumeMoved()) return; if (!last || !cam || !cv.getBoundingClientRect) return; const r = cv.getBoundingClientRect(); const k = r.width ? (cam.width ?? canvas.width) / r.width : 1; const hit = pickLight(last, cam, (e.clientX - r.left) * k, (e.clientY - r.top) * k); if (hit === null && !o.clearOnEmptyClick) return; o.onSelect!(hit, api); });
        // Esc clears the selection (the canvas takes focus on click); an empty-floor click only clears when `clearOnEmptyClick` is set.
        (canvas as unknown as { setAttribute(k: string, v: string): void }).setAttribute("tabindex", "0"); (canvas as unknown as { addEventListener?(t: string, f: (e: { key: string }) => void): void }).addEventListener?.("keydown", (e) => { if (e.key === "Escape") o.onSelect!(null, api); });
        canvas.style.cursor = "pointer";
      }
      let ctl: View3DControl | null = null;
      if (o.orbit !== false) {
        ctl = attachView3D(canvas as unknown as ViewElement, { base: () => (cam ? { yawDeg: cam.yawDeg, pitchDeg: cam.pitchDeg, distance: cam.distance, target: [...(cam.target ?? [0, 0, 0])] as [number, number, number] } : null), size: () => (cam ? Math.min(cam.width, cam.height) : 300), onHome: () => { view = "home"; markAll(); }, cursor: !o.onSelect, fullscreen: fs ?? undefined });
      }
      // Navigation gizmo (axis balls, zoom / pan handles, Fit = back to the framing of this view); redrawn only when the camera changed.
      const gz = ctl ? mountViewGizmo(wrap, gizmoControlFor(ctl, { onChange: () => {}, size: () => (cam ? Math.min(cam.width, cam.height) : 300) }), { right: "calc(var(--nb-ctl-h, 1.5rem) + 0.5rem)" }) : null; let gzKey = "";
      const frame = () => {
        if (dead) return;
        try {
        const wr = wrap as unknown as { clientWidth?: number; clientHeight?: number }; const w = Math.max(2, Math.floor(wr.clientWidth ?? host.clientWidth ?? 320)), h = Math.max(2, Math.floor(wr.clientHeight ?? host.clientHeight ?? 240)); // the bitmap keeps the box's own aspect (no minimum that would stretch it); the wrap is what goes full screen
          // Sharp on a Retina screen: the canvas has devicePixelRatio times the pixels; drawing stays in CSS pixels (the context is scaled).
          const dpr = Math.min(3, Math.max(1, (globalThis as { devicePixelRatio?: number }).devicePixelRatio ?? 1)), pw = Math.round(w * dpr), ph = Math.round(h * dpr);
          if (canvas.width !== pw) canvas.width = pw; if (canvas.height !== ph) canvas.height = ph;
          const ctx = canvas.getContext("2d");
          if (ctx) {
            (ctx as unknown as { setTransform?(a: number, b: number, c: number, d: number, e: number, f: number): void }).setTransform?.(dpr, 0, 0, dpr, 0, 0);
            const base = o.scene ? o.scene(api) : sceneFromGraph(api); const looks = o.looks ? o.looks(api) : looksFromGraph(api);
            const scene = o.selected ? { ...base, selected: o.selected(api) ?? null } : base; last = scene;
            // The framing is worked out when the view is chosen, the fixtures come or go, or the picture is resized: not every frame, so a moving head never makes the picture zoom by itself.
            const fkey = `${view}|${scene.room.width}x${scene.room.depth}x${scene.room.height}|${scene.lights.map((l) => l.id).join(",")}|${(scene.people ?? []).length}|${w}x${h}`;
            if (!fit || fit.key !== fkey) fit = { key: fkey, cam: viewCamera(view, scene.room, w, h, (o.framing ?? "content") === "content" ? contentPoints(scene) : undefined) };
            cam = fit.cam;
            const user = ctl?.user(); if (user) cam = { ...cam, yawDeg: user.yawDeg, pitchDeg: user.pitchDeg, distance: user.distance, target: user.target };
            drawStageScene(ctx, scene, looks, cam);
            const k = `${cam.yawDeg}|${cam.pitchDeg}|${cam.distance}|${(cam.target ?? []).join(",")}`; if (k !== gzKey) { gzKey = k; gz?.update(); }
          }
        } catch (e) { /* one bad frame (e.g. a scene callback that threw) must not stop the loop: report once and go on */ if (!warned) { warned = true; console.warn("stage frame failed", e); } }
        handle = g.requestAnimationFrame ? g.requestAnimationFrame(frame) : 0;
      };
      frame();
      return () => { dead = true; gz?.dispose(); ctl?.dispose(); fs?.dispose(); if (handle && g.cancelAnimationFrame) g.cancelAnimationFrame(handle); };
    },
  };
}
/** Default scene: the fixtures in the graph (position from node params, aim from the beam), in a default room. */
export function sceneFromGraph(api: PanelApi): StageScene { return { room: defaultRoom(), lights: collectFixtures(api).map((f) => ({ id: f.id, position: f.position, direction: f.beam.direction })), haze: 0.3 }; }
export function looksFromGraph(api: PanelApi): Record<string, StageLook> { const o: Record<string, StageLook> = {}; for (const f of collectFixtures(api)) o[f.id] = { intensity: f.beam.intensity, color: f.beam.color }; return o; }
