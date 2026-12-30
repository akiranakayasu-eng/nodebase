import { describe, it, expect } from "vitest";
import { attachView3D, attachView2D, type PointerLike, type OrbitState } from "../src/index";

function fakeEl() {
  const h = new Map<string, (e: PointerLike) => void>();
  return { style: {} as Record<string, string>, addEventListener: (t: string, f: (e: PointerLike) => void) => { h.set(t, f); }, removeEventListener: (t: string) => { h.delete(t); }, fire: (t: string, e: Partial<PointerLike> & Record<string, unknown>) => h.get(t)?.({ pointerId: 1, clientX: 0, clientY: 0, ...e } as PointerLike), has: (t: string) => h.has(t), getBoundingClientRect: () => ({ left: 0, top: 0 }) };
}
const base: OrbitState = { yawDeg: 20, pitchDeg: 30, distance: 10, target: [0, 1, 0] };

describe("attachView3D (standard 3D view operation)", () => {
  it("drag orbits, wheel zooms, shift-drag pans, double-click goes Home", () => {
    const el = fakeEl(); let home = 0; const c = attachView3D(el, { base: () => base, size: () => 600, onHome: () => home++ });
    expect(c.user()).toBeNull();
    el.fire("pointerdown", { clientX: 100, clientY: 100 }); el.fire("pointermove", { clientX: 150, clientY: 100 }); el.fire("pointerup", {});
    expect(c.user()!.yawDeg).toBeCloseTo(20 - 50 * 0.4); expect(c.consumeMoved()).toBe(true); expect(c.consumeMoved()).toBe(false);
    const d0 = c.user()!.distance; el.fire("wheel", { deltaY: -400 }); expect(c.user()!.distance).toBeLessThan(d0);
    const t0 = [...c.user()!.target]; el.fire("pointerdown", { clientX: 0, clientY: 0, shiftKey: true }); el.fire("pointermove", { clientX: 60, clientY: 0 }); el.fire("pointerup", {});
    expect(c.user()!.target).not.toEqual(t0);
    el.fire("dblclick", {}); expect(c.user()).toBeNull(); expect(home).toBe(1);
  });
  it("two fingers zoom and pan; right button pans; a click without movement is not a drag", () => {
    const el = fakeEl(); const c = attachView3D(el, { base: () => base, size: () => 600 });
    el.fire("pointerdown", { pointerId: 1, clientX: 100, clientY: 100 }); el.fire("pointerdown", { pointerId: 2, clientX: 200, clientY: 100 });
    el.fire("pointermove", { pointerId: 2, clientX: 300, clientY: 100 }); expect(c.user()!.distance).toBeLessThan(base.distance);
    el.fire("pointerup", { pointerId: 1 }); el.fire("pointerup", { pointerId: 2 }); c.consumeMoved();
    el.fire("pointerdown", { clientX: 5, clientY: 5 }); el.fire("pointerup", {}); expect(c.consumeMoved()).toBe(false);
    const c2 = attachView3D(fakeEl(), { base: () => null, size: () => 1 }); expect(c2.user()).toBeNull();
  });
  it("dispose removes the listeners and the cursor is set", () => {
    const el = fakeEl(); const c = attachView3D(el, { base: () => base, size: () => 600 }); expect(el.style.cursor).toBe("grab"); expect(el.style.touchAction).toBe("none");
    c.dispose(); expect(el.has("wheel")).toBe(false);
  });
});

describe("attachView2D (plan / side view)", () => {
  it("wheel zooms around the cursor, drag pans, double-click goes Home", () => {
    const el = fakeEl(); let v = { x: 0, y: 0, zoom: 1 };
    attachView2D(el, { get: () => v, set: (n) => { v = n; }, home: () => ({ x: 0, y: 0, zoom: 1 }) });
    el.fire("wheel", { clientX: 100, clientY: 100, deltaY: -400 }); expect(v.zoom).toBeGreaterThan(1);
    const wx = (100 - v.x) / v.zoom; expect(wx).toBeCloseTo(100, 6); // the point under the cursor stays under the cursor
    const x0 = v.x; el.fire("pointerdown", { clientX: 0, clientY: 0 }); el.fire("pointermove", { clientX: 30, clientY: 0 }); const x1 = v.x; el.fire("pointerup", {}); expect(x1 - x0).toBeCloseTo(30, 6);
    el.fire("dblclick", {}); expect(v).toEqual({ x: 0, y: 0, zoom: 1 });
  });
});

import { createViewportSync } from "../src/view3d";
describe("createViewportSync: both axes and the pixel ratio refresh the buffer", () => {
  it("height-only and width-only changes are detected; aspect = w/h", () => {
    const s = createViewportSync();
    expect(s(400, 300).changed).toBe(true);
    expect(s(400, 300).changed).toBe(false);
    const a = s(400, 600); expect(a.changed).toBe(true); expect(a.aspect).toBeCloseTo(400 / 600);
    const b = s(700, 600); expect(b.changed).toBe(true); expect(b.aspect).toBeCloseTo(700 / 600);
    expect(s(700, 600, 2).changed).toBe(true);
  });
});

import { attachViewport2D, zoomView2D, fitView2D, panView2D } from "../src/view3d";
describe("attachViewport2D (Blender-like 2D views)", () => {
  const size = () => ({ w: 400, h: 200 });
  it("zoomView2D keeps the point under the cursor; fitView2D frames the whole box centred", () => {
    const v = zoomView2D({ x: 10, y: 20, zoom: 1 }, 2, 100, 50); expect((100 - v.x) / v.zoom).toBeCloseTo((100 - 10) / 1, 6); expect((50 - v.y) / v.zoom).toBeCloseTo(30, 6);
    expect(zoomView2D({ x: 0, y: 0, zoom: 1 }, 1e9, 0, 0, 0.1, 5).zoom).toBe(5);
    const f = fitView2D({ x0: 0, y0: 0, x1: 100, y1: 100 }, 400, 200, 0); expect(f.zoom).toBeCloseTo(2, 6); expect(100 * f.zoom + f.x - 200).toBeCloseTo(-(0 * f.zoom + f.x - 200), 6); expect(f.y).toBeCloseTo(0, 6);
    expect(panView2D({ x: 1, y: 2, zoom: 3 }, 4, 5)).toEqual({ x: 5, y: 7, zoom: 3 });
  });
  it("wheel zooms, Shift / Ctrl wheel pan, middle drag pans, Home and double-click Fit, keys only while the pointer is over", () => {
    const el = fakeEl(), keys = fakeEl(); let v = { x: 0, y: 0, zoom: 1 };
    const c = attachViewport2D(el, { get: () => v, set: (n) => { v = n; }, size, bounds: () => ({ x0: 0, y0: 0, x1: 100, y1: 100 }), fitMargin: 0, keys: keys as never });
    el.fire("wheel", { clientX: 50, clientY: 50, deltaY: -400 }); expect(v.zoom).toBeGreaterThan(1);
    const y0 = v.y; el.fire("wheel", { clientX: 0, clientY: 0, deltaY: 100, shiftKey: true }); expect(v.y).toBeLessThan(y0);
    const x0 = v.x; el.fire("wheel", { clientX: 0, clientY: 0, deltaY: 100, ctrlKey: true }); expect(v.x).toBeLessThan(x0);
    const z = v.zoom, x1 = v.x; el.fire("pointerdown", { button: 1, clientX: 0, clientY: 0 }); el.fire("pointermove", { clientX: 30, clientY: 0 }); el.fire("pointerup", {}); expect(v.x - x1).toBeCloseTo(30, 6); expect(v.zoom).toBe(z); expect(c.consumeMoved()).toBe(true);
    el.fire("dblclick", {}); expect(v.zoom).toBeCloseTo(2, 6);
    v = { x: 5, y: 5, zoom: 7 }; el.fire("pointerleave", {}); keys.fire("keydown", { key: "Home", code: "Home" }); expect(v.zoom).toBe(7);
    el.fire("pointerenter", {}); keys.fire("keydown", { key: "Home", code: "Home" }); expect(v.zoom).toBeCloseTo(2, 6);
    keys.fire("keydown", { key: "+", code: "NumpadAdd" }); expect(v.zoom).toBeCloseTo(2.4, 6);
    keys.fire("keydown", { key: "x", code: "KeyX", target: { tagName: "INPUT" } }); c.dispose(); keys.fire("keydown", { key: "+", code: "NumpadAdd" }); expect(v.zoom).toBeCloseTo(2.4, 6);
  });
  it("leftButton select: the left button is the app's, the middle one and Shift + left move the picture; the trackpad pans, pinch zooms", () => {
    const el = fakeEl(); let v = { x: 0, y: 0, zoom: 1 }; attachViewport2D(el, { get: () => v, set: (n) => { v = n; }, size, leftButton: "select", keys: fakeEl() as never });
    el.fire("pointerdown", { button: 0, clientX: 0, clientY: 0 }); el.fire("pointermove", { clientX: 30, clientY: 0 }); el.fire("pointerup", {}); expect(v.x).toBe(0);
    el.fire("pointerdown", { button: 0, shiftKey: true, clientX: 0, clientY: 0 }); el.fire("pointermove", { clientX: 20, clientY: 0 }); el.fire("pointerup", {}); expect(v.x).toBe(20);
    el.fire("dblclick", {}); expect(v.x).toBe(20);
    el.fire("wheel", { clientX: 0, clientY: 0, deltaX: 3, deltaY: 4, wheelDeltaY: -12 }); expect(v.x).toBe(17); expect(v.y).toBe(-4);
    const z = v.zoom; el.fire("wheel", { clientX: 0, clientY: 0, deltaX: 0, deltaY: -20, wheelDeltaY: 60, ctrlKey: true }); expect(v.zoom).toBeGreaterThan(z);
  });
});

describe("gizmoControlFor (legacy camera + navigation gizmo)", () => {
  it("axis, second click = opposite side, zoom, pan, Fit back to the app camera", async () => {
    const { attachView3D, gizmoControlFor } = await import("../src/view3d");
    const el = fakeEl(), base = { yawDeg: -34, pitchDeg: 20, distance: 6, target: [0, 1, 0] as [number, number, number] };
    const ctl = attachView3D(el as never, { base: () => base, size: () => 400 });
    let n = 0; const g = gizmoControlFor(ctl, { onChange: () => n++, size: () => 400, easeMs: 0 });
    g.clickAxis("front"); expect(ctl.user()!.yawDeg).toBe(0); expect(ctl.user()!.pitchDeg).toBe(0);
    g.clickAxis("front"); expect(ctl.user()!.yawDeg).toBe(180);
    const d0 = ctl.user()!.distance; g.zoom(2); expect(ctl.user()!.distance).toBeCloseTo(d0 * 2, 5);
    g.pan(40, 0); expect(ctl.user()!.target[0]).not.toBe(0);
    g.fit(); expect(ctl.user()).toBeNull(); expect(n).toBeGreaterThan(3);
    g.fit(); g.clickAxis("top"); g.fit(); expect(ctl.user()).toBeNull();
  });
});
