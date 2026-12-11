import { describe, it, expect } from "vitest";
import { fitView, screenToWorld, worldToScreen, zoomAt, pan, MIN_ZOOM, MAX_ZOOM, marquee, select, clear, hitNode, hitPort, hitEdge, inputPos, outputPos, nodeSize, type UiNode } from "../src";
const close = (a: number, b: number) => expect(Math.abs(a - b)).toBeLessThan(1e-6);
const A: UiNode = { id: "a", pos: [0, 0], inputs: [], outputs: ["out"] };
const B: UiNode = { id: "b", pos: [300, 40], inputs: ["in"], outputs: [] };
describe("viewport", () => {
  it("round trips", () => {
    const vp = { x: 30, y: -20, zoom: 1.7 }; const p = worldToScreen(vp, { x: 12, y: 34 }); const w = screenToWorld(vp, p);
    close(w.x, 12); close(w.y, 34);
  });
  it("zoom keeps the point under the cursor", () => {
    const vp = { x: 10, y: 20, zoom: 1 }; const s = { x: 200, y: 150 };
    const before = screenToWorld(vp, s); const vp2 = zoomAt(vp, s, 3); const after = screenToWorld(vp2, s);
    close(before.x, after.x); close(before.y, after.y); expect(vp2.zoom).toBeGreaterThan(1);
  });
  it("clamps zoom", () => {
    let vp = { x: 0, y: 0, zoom: 1 };
    for (let i = 0; i < 100; i++) vp = zoomAt(vp, { x: 0, y: 0 }, 1); close(vp.zoom, MAX_ZOOM);
    for (let i = 0; i < 200; i++) vp = zoomAt(vp, { x: 0, y: 0 }, -1); close(vp.zoom, MIN_ZOOM);
    expect(pan({ x: 1, y: 2, zoom: 1 }, 3, 4)).toEqual({ x: 4, y: 6, zoom: 1 });
  });
});
describe("selection and hit", () => {
  it("marquee edges", () => {
    const { w } = nodeSize(A);
    expect(marquee(clear(), [A, B], { x: w, y: 0, w: 10, h: 10 }).has("a")).toBe(true);
    expect(marquee(clear(), [A, B], { x: w + 1, y: 0, w: 10, h: 10 }).has("a")).toBe(false);
    expect(marquee(new Set(["b"]), [A, B], { x: 0, y: 0, w: 5, h: 5 }, { add: true })).toEqual(new Set(["a", "b"]));
    expect(select(new Set(["a"]), "a", { add: true }).size).toBe(0);
  });
  it("hits node, port, edge", () => {
    expect(hitNode([A, B], { x: 5, y: 5 })?.id).toBe("a");
    expect(hitNode([A, B], { x: 250, y: 5 })).toBeUndefined();
    const o = outputPos(A, 0);
    expect(hitPort([A, B], { x: o.x + 5, y: o.y })?.side).toBe("out");
    expect(hitPort([A, B], { x: o.x + 20, y: o.y })).toBeUndefined();
    const i = inputPos(B, 0);
    const e = { from: ["a", 0] as [string, number], to: ["b", 0] as [string, number] };
    const mid = { x: (o.x + i.x) / 2, y: (o.y + i.y) / 2 };
    expect(hitEdge([A, B], [e], mid)).toBe(e);
    expect(hitEdge([A, B], [e], { x: mid.x, y: mid.y + 100 })).toBeUndefined();
  });
});

describe("fitView", () => {
  it("fits all boxes inside the view", () => {
    const boxes = [{ x: 0, y: 0, w: 160, h: 60 }, { x: 1600, y: 900, w: 160, h: 60 }];
    const vp = fitView(boxes, 800, 500);
    for (const b of boxes) { const a = worldToScreen(vp, { x: b.x, y: b.y }); const c = worldToScreen(vp, { x: b.x + b.w, y: b.y + b.h }); expect(a.x).toBeGreaterThanOrEqual(0); expect(a.y).toBeGreaterThanOrEqual(0); expect(c.x).toBeLessThanOrEqual(800); expect(c.y).toBeLessThanOrEqual(500); }
    expect(fitView([], 800, 500)).toEqual({ x: 40, y: 40, zoom: 1 });
  });
});
