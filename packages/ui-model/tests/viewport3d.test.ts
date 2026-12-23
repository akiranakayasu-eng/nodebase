import { describe, it, expect } from "vitest";
import { attachViewport3D, frameView, pivotView, axisNameOf, isTrackpad, panView, toAxis, turnView, viewCamera, viewKey, viewTitle, type ViewState } from "../src/viewport3d";

const home: ViewState = { yawDeg: 40, pitchDeg: 20, distance: 100, target: [0, 0, 0], ortho: false };
const key = (code: string, more: object = {}) => ({ key: code, code, ...more });
const k = (s: ViewState, code: string, more: object = {}) => viewKey(s, key(code, more), home, 1, 1000, 200, 35)!;
function fake() {
  const ls: Record<string, ((e: any) => void)[]> = {};
  return { clientHeight: 200, addEventListener: (t: string, f: (e: any) => void) => { (ls[t] ??= []).push(f); }, removeEventListener: (t: string, f: (e: any) => void) => { ls[t] = (ls[t] ?? []).filter((x) => x !== f); }, fire: (t: string, e: object = {}) => ls[t]?.forEach((f) => f({ preventDefault() {}, stopPropagation() {}, pointerId: 1, ...e })) };
}

describe("Blender-like viewport", () => {
  it("axis keys look along the axis in orthographic; Ctrl gives the opposite side", () => {
    const f = k(home, "Numpad1"); expect(axisNameOf(f)).toBe("front"); expect(f.ortho).toBe(true); expect(viewTitle(f)).toBe("Front Orthographic");
    expect(axisNameOf(k(home, "Digit1", { ctrlKey: true }))).toBe("back"); expect(axisNameOf(k(home, "Numpad3"))).toBe("right"); expect(axisNameOf(k(home, "Numpad7"))).toBe("top");
    const top = viewCamera(k(home, "Numpad7"), 35); expect(top.position[1]).toBeCloseTo(100, 6); expect(top.up[2]).toBeCloseTo(-1, 6);
  });
  it("orbiting leaves the automatic orthographic view, but keeps one chosen with 5", () => {
    expect(turnView(toAxis(home, "front"), 10, 0).ortho).toBe(false);
    expect(turnView(k(home, "Numpad5"), 10, 0).ortho).toBe(true);
  });
  it("turns 15° by 4/6/8/2, goes over the pole, and pans by Ctrl", () => {
    expect(k(home, "Numpad4").yawDeg).toBeCloseTo(25, 6); expect(k(home, "Numpad6").yawDeg).toBeCloseTo(55, 6); expect(k(home, "Numpad8").pitchDeg).toBeCloseTo(35, 6);
    let s = home; for (let i = 0; i < 6; i++) s = k(s, "Numpad8"); expect(s.pitchDeg).toBeCloseTo(110, 6);
    expect(k(home, "Numpad4", { ctrlKey: true }).target).not.toEqual(home.target);
  });
  it("pans so the point under the pointer follows it", () => {
    const s = panView({ ...home, yawDeg: 0, pitchDeg: 0 }, 100, 0, 200, 35); expect(s.target[0]).toBeCloseTo(-100 * Math.tan((17.5 * Math.PI) / 180), 6);
  });
  it("tells a trackpad from a mouse wheel", () => {
    expect(isTrackpad({ deltaX: 0, deltaY: 4, wheelDeltaY: -12 })).toBe(true); expect(isTrackpad({ deltaX: 0, deltaY: 100, wheelDeltaY: -120 })).toBe(false);
  });
  it("controller: middle drag orbits, Shift pans, Ctrl zooms, keys only while the pointer is over the view", () => {
    const el = fake(), keys = fake(); const c = attachViewport3D(el, { home, keys, onChange: () => {} });
    const dragBy = (more: object) => { el.fire("pointerdown", { button: 1, clientX: 0, clientY: 0 }); el.fire("pointermove", { clientX: 10, clientY: 10, ...more }); el.fire("pointerup"); };
    dragBy({}); expect(c.state().yawDeg).toBeCloseTo(36, 6);
    c.home(); dragBy({ shiftKey: true }); expect(c.state().yawDeg).toBe(40); expect(c.state().target).not.toEqual([0, 0, 0]);
    c.home(); dragBy({ ctrlKey: true }); expect(c.state().distance).toBeGreaterThan(100);
    c.home(); el.fire("pointerleave"); keys.fire("keydown", key("Numpad1")); expect(axisNameOf(c.state())).toBeNull();
    el.fire("pointerenter"); keys.fire("keydown", key("Numpad1")); expect(axisNameOf(c.state())).toBe("front");
    keys.fire("keydown", { ...key("Numpad7"), target: { tagName: "INPUT" } }); expect(axisNameOf(c.state())).toBe("front");
    c.dispose(); keys.fire("keydown", key("Numpad7")); expect(axisNameOf(c.state())).toBe("front");
  });
  it("leftButton select: the left mouse button does not turn the view, the middle one does, touch still does, no double-click reset", () => {
    const el = fake(); const c = attachViewport3D(el, { home, leftButton: "select", onChange: () => {} });
    const drag = (button: number, pointerType = "mouse") => { el.fire("pointerdown", { button, pointerType, clientX: 0, clientY: 0 }); el.fire("pointermove", { clientX: 20, clientY: 0 }); el.fire("pointerup"); };
    drag(0); expect(c.state().yawDeg).toBe(home.yawDeg);
    drag(1); expect(c.state().yawDeg).not.toBe(home.yawDeg);
    const y = c.state().yawDeg; drag(0, "touch"); expect(c.state().yawDeg).not.toBe(y);
    el.fire("dblclick"); expect(c.state().yawDeg).not.toBe(home.yawDeg);
  });
});

describe("View Selected and Orbit Around Selection", () => {
  const b = { center: [10, 5, -3] as [number, number, number], radius: 4 };
  it("frameView puts the selection in the middle and fits its sphere in the height, keeping the direction", () => {
    const f = frameView(home, b, 35); expect(f.target).toEqual(b.center); expect(f.yawDeg).toBe(home.yawDeg);
    expect(f.distance * Math.sin((17.5 * Math.PI) / 180)).toBeCloseTo(4 * 1.15, 6);
  });
  it("pivotView keeps the camera where it is and looks at the new centre", () => {
    const p = pivotView(home, b.center, 35); expect(viewCamera(p, 35).position.map((x) => +x.toFixed(6))).toEqual(viewCamera(home, 35).position.map((x) => +x.toFixed(6))); expect(p.target).toEqual(b.center);
  });
  it("'.' frames the selection when there is one (home framing otherwise); a turn with orbitSelection starts by centring the selection; zoom may go closer to a small selection", () => {
    let cur: typeof b | null = b; const el = fake(), keys = fake();
    const c = attachViewport3D(el, { home, keys, selection: () => cur, distanceMin: 60, onChange: () => {} });
    el.fire("pointerenter"); keys.fire("keydown", key("NumpadDecimal")); expect(c.state().target).toEqual(b.center);
    cur = null; keys.fire("keydown", key("Period")); expect(c.state().target).toEqual(home.target);
    cur = b; expect(c.orbitSelection()).toBe(false); c.orbitSelection(true);
    el.fire("pointerdown", { button: 1, clientX: 0, clientY: 0 }); el.fire("pointermove", { clientX: 10, clientY: 0 }); expect(c.state().target).toEqual(b.center); el.fire("pointerup");
    for (let i = 0; i < 60; i++) el.fire("wheel", { deltaX: 0, deltaY: -100 }); expect(c.state().distance).toBeLessThan(60); expect(c.state().distance).toBeGreaterThanOrEqual(4 * 1.2 - 1e-9);
  });
});
