import { describe, it, expect } from "vitest";
import { attachView3D, attachView2D, type PointerLike, type OrbitState } from "../src/index";

function fakeEl() {
  const h = new Map<string, (e: PointerLike) => void>();
  return { style: {} as Record<string, string>, addEventListener: (t: string, f: (e: PointerLike) => void) => { h.set(t, f); }, removeEventListener: (t: string) => { h.delete(t); }, fire: (t: string, e: Partial<PointerLike>) => h.get(t)?.({ pointerId: 1, clientX: 0, clientY: 0, ...e } as PointerLike), has: (t: string) => h.has(t), getBoundingClientRect: () => ({ left: 0, top: 0 }) };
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

import { isTrackpadWheel, viewTo, DEFAULT_VIEWS } from "../src/view3d";
describe("attachView3D scheme blender (Blender 3D Viewport navigation)", () => {
  const mk = (extra = {}) => { const el = fakeEl(); let n = 0; const c = attachView3D(el, { base: () => base, size: () => 600, scheme: "blender", onChange: () => n++, ...extra }); return { el, c, count: () => n }; };
  it("middle drag orbits, Shift+middle pans, Ctrl+middle zooms, right button does nothing", () => {
    const { el, c, count } = mk();
    el.fire("pointerdown", { button: 1 }); el.fire("pointermove", { clientX: 50 }); el.fire("pointerup", {}); expect(c.user()!.yawDeg).toBeCloseTo(0); expect(count()).toBe(1);
    const t0 = [...c.user()!.target]; el.fire("pointerdown", { button: 1, shiftKey: true }); el.fire("pointermove", { clientX: 40 }); el.fire("pointerup", {}); expect(c.user()!.target).not.toEqual(t0);
    const d0 = c.user()!.distance; el.fire("pointerdown", { button: 1, ctrlKey: true }); el.fire("pointermove", { clientY: -30 }); el.fire("pointerup", {}); expect(c.user()!.distance).toBeLessThan(d0);
    const s = JSON.stringify(c.user()); el.fire("pointerdown", { button: 2 }); el.fire("pointermove", { clientX: 80 }); el.fire("pointerup", {}); expect(JSON.stringify(c.user())).toBe(s);
  });
  it("trackpad two fingers orbit, Shift pans, pinch (Ctrl+wheel) zooms; a mouse wheel zooms", () => {
    const { el, c } = mk();
    el.fire("wheel", { deltaX: 10, deltaY: 0.5 }); expect(c.user()!.yawDeg).not.toBe(base.yawDeg); expect(c.user()!.distance).toBe(base.distance);
    const t0 = [...c.user()!.target]; el.fire("wheel", { deltaX: 0, deltaY: 6, shiftKey: true }); expect(c.user()!.target).not.toEqual(t0);
    const d0 = c.user()!.distance; el.fire("wheel", { deltaY: -5, ctrlKey: true }); expect(c.user()!.distance).toBeLessThan(d0);
    const y0 = c.user()!.yawDeg, d1 = c.user()!.distance; el.fire("wheel", { deltaY: 100 }); expect(c.user()!.distance).toBeGreaterThan(d1); expect(c.user()!.yawDeg).toBe(y0);
    expect(isTrackpadWheel({ pointerId: 1, clientX: 0, clientY: 0, deltaY: 100 })).toBe(false); expect(isTrackpadWheel({ pointerId: 1, clientX: 0, clientY: 0, deltaY: 3.5 })).toBe(true);
  });
  it("numpad / digit 1, 3, 7 set front / right / top in orthographic; Ctrl the opposite; 5 toggles; orbiting returns to perspective", () => {
    const { el, c } = mk({ views: { right: { yawDeg: 77, pitchDeg: 0 } } });
    el.fire("keydown", { code: "Numpad1" }); expect(c.user()).toMatchObject({ yawDeg: 0, pitchDeg: 0, ortho: true });
    el.fire("keydown", { code: "Digit3" }); expect(c.user()!.yawDeg).toBe(77);
    el.fire("keydown", { code: "Numpad7", ctrlKey: true }); expect(c.user()!.pitchDeg).toBe(DEFAULT_VIEWS.bottom.pitchDeg);
    el.fire("pointerdown", {}); el.fire("pointermove", { clientX: 20 }); el.fire("pointerup", {}); expect(c.user()!.ortho).toBeUndefined();
    el.fire("keydown", { code: "Numpad5" }); expect(c.user()!.ortho).toBe(true);
    el.fire("pointerdown", {}); el.fire("pointermove", { clientX: 40 }); el.fire("pointerup", {}); expect(c.user()!.ortho).toBe(true); // set by 5: stays
    el.fire("keydown", { code: "Home" }); expect(c.user()).toBeNull();
    expect(viewTo(base, "top").pitchDeg).toBeLessThanOrEqual(89);
  });
  it("the standard scheme ignores keys and keeps right-button pan", () => {
    const el = fakeEl(); const c = attachView3D(el, { base: () => base, size: () => 600 }); expect(el.has("keydown")).toBe(false);
    el.fire("pointerdown", { button: 2 }); el.fire("pointermove", { clientX: 40 }); expect(c.user()!.target).not.toEqual(base.target);
  });
});
