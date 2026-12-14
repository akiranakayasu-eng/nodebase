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

interface CanvasEl { width: number; height: number; getContext(t: "2d"): Ctx2D | null; style: { width: string; height: string; display: string }; setAttribute(k: string, v: string): void }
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
      const w = Math.max(240, Math.floor(host.clientWidth ?? 320)), h = Math.max(200, Math.floor(host.clientHeight ?? 240));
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
