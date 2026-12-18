import { describe, it, expect } from "vitest";
import { drawStageScene, viewCamera, lightDirection, defaultRoom, project, createStagePanel } from "../src/index";
import type { Ctx2D, StageScene } from "../src/index";

function rec() {
  const log: { op: string; fill?: string; stroke?: string; alpha: number; pts: [number, number][] }[] = []; let cur: [number, number][] = [];
  const ctx: Ctx2D = {
    fillStyle: "", strokeStyle: "", lineWidth: 1, globalAlpha: 1, clearRect() {}, fillRect() {},
    beginPath() { cur = []; }, moveTo(x, y) { cur.push([x, y]); }, lineTo(x, y) { cur.push([x, y]); }, closePath() {}, arc(x, y) { cur.push([x, y]); },
    fill() { log.push({ op: "fill", fill: ctx.fillStyle, alpha: ctx.globalAlpha, pts: [...cur] }); }, stroke() { log.push({ op: "stroke", stroke: ctx.strokeStyle, alpha: ctx.globalAlpha, pts: [...cur] }); },
  };
  return { ctx, log };
}
const scene = (over: Partial<StageScene> = {}): StageScene => ({ room: defaultRoom(), lights: [{ id: "a", position: [0, 3, -1], pan: 0, tilt: 20, shape: "round", beamDeg: 30 }, { id: "b", position: [1.5, 3, 0], tilt: 0, shape: "panel" }], people: [{ x: 0, z: 1 }, { x: -1, z: 0, pose: "sit" }], haze: 0.5, ...over });
const on = { a: { intensity: 1, color: [1, 0.5, 0.2] as [number, number, number] }, b: { intensity: 1, color: [0.2, 0.5, 1] as [number, number, number] } };

describe("stage scene", () => {
  it("aims by pan/tilt, or by a direction vector", () => {
    expect(lightDirection({ id: "x", position: [0, 3, 0], pan: 0, tilt: 0 })[1]).toBeCloseTo(-1, 5);
    const d = lightDirection({ id: "x", position: [0, 3, 0], direction: [0, 0, 5] }); expect(d[2]).toBeCloseTo(1, 5);
  });
  it("every view puts the room's corners inside the picture", () => {
    for (const v of ["home", "top", "front", "side"] as const) {
      const room = defaultRoom(), cam = viewCamera(v, room, 480, 320);
      for (const x of [-room.width / 2, room.width / 2]) for (const y of [0, room.height]) for (const z of [-room.depth / 2, room.depth / 2]) {
        const p = project([x, y, z], cam)!; expect(p, v).not.toBeNull(); expect(p.x, `${v} x`).toBeGreaterThan(-1); expect(p.x, `${v} x`).toBeLessThan(481); expect(p.y, `${v} y`).toBeGreaterThan(-1); expect(p.y, `${v} y`).toBeLessThan(321);
      }
    }
  });
  it("draws without NaN for every view, with lights on and off", () => {
    for (const v of ["home", "top", "front", "side"] as const) for (const looks of [on, {}]) { const r = rec(); drawStageScene(r.ctx, scene(), looks, viewCamera(v, defaultRoom(), 400, 300)); for (const e of r.log) for (const [x, y] of e.pts) { expect(Number.isFinite(x) && Number.isFinite(y), v).toBe(true); } }
  });
  it("shows the light with the look the app gives, and nothing for a dark fixture", () => {
    const lit = rec(); drawStageScene(lit.ctx, scene(), on, viewCamera("home", defaultRoom(), 400, 300)); const dark = rec(); drawStageScene(dark.ctx, scene(), {}, viewCamera("home", defaultRoom(), 400, 300));
    expect(lit.log.some((e) => e.fill === "rgb(255,128,51)")).toBe(true); expect(dark.log.some((e) => e.fill === "rgb(255,128,51)")).toBe(false); expect(lit.log.length).toBeGreaterThan(dark.log.length);
  });
  it("haze makes the cone clearer", () => {
    const cone = (h: number) => { const r = rec(); drawStageScene(r.ctx, scene({ haze: h }), { a: on.a }, viewCamera("home", defaultRoom(), 400, 300)); return Math.max(...r.log.filter((e) => e.op === "fill" && e.fill === "rgb(255,128,51)" && e.pts.length === 3).map((e) => e.alpha), 0); };
    expect(cone(0)).toBeLessThan(cone(1)); expect(cone(1)).toBeGreaterThan(0.2);
  });
  it("people are opaque and drawn over what is farther away, under what is nearer", () => {
    // a person at the back wall (far) and a light beam in front of it, seen from the front: the beam is drawn after (over) the far person
    const s: StageScene = { room: defaultRoom(), lights: [{ id: "n", position: [0, 3, 2.5], pan: 0, tilt: 0 }], people: [{ x: 0, z: -3 }, { x: 0.3, z: 3 }], haze: 1 };
    const r = rec(); drawStageScene(r.ctx, s, { n: { intensity: 1, color: [1, 1, 1] } }, viewCamera("front", s.room, 400, 300));
    const opaque = r.log.filter((e) => e.op === "fill" && e.fill === "#3b4252" && e.alpha === 1); expect(opaque.length).toBe(4); // body + head for each of the 2 people
    const idx = (e: (typeof r.log)[number]) => r.log.indexOf(e); const white = r.log.findIndex((e) => e.fill === "rgb(255,255,255)" && e.alpha < 1);
    const bodies = opaque.filter((_, i) => i % 2 === 0); const sizes = bodies.map((b) => Math.max(...b.pts.map((p) => p[1])) - Math.min(...b.pts.map((p) => p[1])));
    const far = bodies[sizes.indexOf(Math.min(...sizes))], near = bodies[sizes.indexOf(Math.max(...sizes))];
    expect(idx(far)).toBeLessThan(white); expect(idx(near)).toBeGreaterThan(white);
  });
  it("the panel with view buttons mounts on a fake DOM and the buttons do not change size", () => {
    const mk = (tag: string): any => { const el: any = { tag, style: {}, attrs: {} as Record<string, string>, kids: [] as any[], width: 0, height: 0, textContent: "", appendChild(c: any) { el.kids.push(c); return c; }, setAttribute(k: string, v: string) { el.attrs[k] = v; }, addEventListener(t: string, f: () => void) { el["on" + t] = f; }, getContext: () => null }; return el; };
    const host: any = { clientWidth: 400, clientHeight: 300, ownerDocument: { createElement: mk }, appendChild(c: any) { host.kid = c; return c; } };
    const def = createStagePanel({ scene: () => scene(), looks: () => on }); const stop = def.mount(host, {} as never) as () => void;
    const bar = host.kid.kids.find((k: any) => k.attrs["data-testid"] === "stage-view-bar"); expect(bar.kids.map((b: any) => b.textContent)).toEqual(["Home", "Top", "Front", "Side"]);
    const before = bar.kids.map((b: any) => b.style.width); bar.kids[1].onclick(); expect(bar.kids.map((b: any) => b.style.width)).toEqual(before); expect(bar.kids[1].attrs["aria-pressed"]).toBe("true"); stop();
  });
});
