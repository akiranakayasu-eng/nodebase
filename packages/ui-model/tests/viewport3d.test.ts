import { describe, it, expect } from "vitest";
import { VIEW_SURFACE, fitPoints, attachViewport3D, clickAxis, lerpView, OPPOSITE_AXIS, hingeDragAngle, frameView, pivotView, axisNameOf, isTrackpad, panView, toAxis, turnView, projectView, viewCamera, viewKey, viewTitle, type ViewState } from "../src/viewport3d";

const home: ViewState = { yawDeg: 40, pitchDeg: 20, distance: 100, target: [0, 0, 0], ortho: false };
const key = (code: string, more: object = {}) => ({ key: code, code, ...more });
const k = (s: ViewState, code: string, more: object = {}) => viewKey(s, key(code, more), home, 1, 1000, 200, 35)!;
function fake() {
  const ls: Record<string, ((e: any) => void)[]> = {};
  return { clientHeight: 200, addEventListener: (t: string, f: (e: any) => void) => { (ls[t] ??= []).push(f); }, removeEventListener: (t: string, f: (e: any) => void) => { ls[t] = (ls[t] ?? []).filter((x) => x !== f); }, fire: (t: string, e: object = {}) => ls[t]?.forEach((f) => f({ preventDefault() {}, stopPropagation() {}, pointerId: 1, ...e })) };
}

describe("perspective-only views and tight Fit", () => {
  const raf = (f: (t: number) => void) => f(1e9);
  it("perspectiveOnly: key 5, the axis balls and toggleOrtho never make the view orthographic", () => {
    const el = fake(), keys = fake(); const c = attachViewport3D(el, { home, keys, perspectiveOnly: true, easeMs: 0, onChange: () => {} });
    expect(c.perspectiveOnly).toBe(true); expect(c.state().ortho).toBe(false);
    c.toggleOrtho(); expect(c.state().ortho).toBe(false); c.axis("front" as never); expect(c.state().ortho).toBe(false); c.set({ ...home, ortho: true }); expect(c.state().ortho).toBe(false);
    const free = attachViewport3D(fake(), { home, easeMs: 0, onChange: () => {} }); expect(free.perspectiveOnly).toBe(false); free.toggleOrtho(); expect(free.state().ortho).toBe(true);
  });
  it("fitPoints: a long scene is framed closer than its bounding sphere, and every point stays inside the picture", () => {
    const pts: [number, number, number][] = []; for (const x of [-100, 100]) for (const y of [-5, 5]) for (const z of [-5, 5]) pts.push([x, y, z]);
    const s: ViewState = { ...home, yawDeg: 0, pitchDeg: 0 }, aspect = 16 / 9, fov = 35;
    const sphere = frameView(s, { center: [0, 0, 0], radius: Math.hypot(100, 5, 5) }, fov);
    const tight = fitPoints(s, pts, fov, aspect, 1);
    expect(tight.distance).toBeLessThan(sphere.distance);
    for (const p of pts) { const q = projectView(tight, fov, 1600, 900, p)!; expect(q).not.toBeNull(); expect(q.x).toBeGreaterThanOrEqual(-1); expect(q.x).toBeLessThanOrEqual(1601); expect(q.y).toBeGreaterThanOrEqual(-1); expect(q.y).toBeLessThanOrEqual(901); }
    const wide = frameView(s, { center: [0, 0, 0], radius: 1, points: pts }, fov, 1, aspect); expect(wide.distance).toBeCloseTo(tight.distance, 6);
    const sq = fitPoints(s, pts, fov, 1, 1); expect(sq.distance).toBeGreaterThan(tight.distance);
  });
  it("Fit uses the points the app gives (and the window shape)", () => {
    const el = fake() as any; el.clientWidth = 1600; el.clientHeight = 900; let got: any = null;
    const pts: [number, number, number][] = [[-100, 0, 0], [100, 0, 0]];
    const c = attachViewport3D(el, { home: { ...home, yawDeg: 0, pitchDeg: 0 }, bounds: () => ({ center: [0, 0, 0], radius: 100, points: pts }), easeMs: 0, raf, onChange: () => { got = 1; } });
    c.fit(); const d = c.state().distance; expect(d).toBeLessThan(100 * 1.15 / Math.sin((35 * Math.PI / 180) / 2)); expect(got).toBe(1);
  });
});

describe("view background", () => {
  it("a view gets the view surface colour, apart from the panel body, unless the host set one", () => {
    const a = fake() as any; a.style = {}; attachViewport3D(a, { home, onChange: () => {} }); expect(a.style.background).toBe(VIEW_SURFACE); expect(VIEW_SURFACE).toContain("--nb-view-bg");
    const b = fake() as any; b.style = { background: "red" }; attachViewport3D(b, { home, onChange: () => {} }); expect(b.style.background).toBe("red");
  });
});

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

describe("grab and drag in the 3D view", () => {
  const mk = (leftButton: "orbit" | "select", hit: boolean) => { const el = fake(), log: string[] = []; let changes = 0;
    const ctl = attachViewport3D(el, { home, leftButton, keys: el, onChange: () => { changes++; }, grab: { start: (p) => { log.push(`start ${p.x},${p.y}`); return hit; }, move: (p) => log.push(`move ${p.dx},${p.dy}`), end: (c) => log.push(`end ${c}`) } });
    return { el, log, ctl, changes: () => changes }; };
  const down = { button: 0, clientX: 10, clientY: 10 };
  it("a short press is not a grab; a drag on a thing is, and the view does not turn", () => {
    const v = mk("select", true); v.el.fire("pointerdown", down); v.el.fire("pointermove", { clientX: 12, clientY: 11 }); v.el.fire("pointerup", { clientX: 12, clientY: 11 });
    expect(v.log).toEqual([]);
    v.el.fire("pointerdown", down); v.el.fire("pointermove", { clientX: 20, clientY: 10 }); v.el.fire("pointermove", { clientX: 25, clientY: 13 }); v.el.fire("pointerup", { clientX: 25, clientY: 13 });
    expect(v.log).toEqual(["start 10,10", "move 10,0", "move 5,3", "end true"]); expect(v.changes()).toBe(0);
  });
  it("Escape cancels once, and the rest of the drag does nothing", () => {
    const v = mk("orbit", true); v.el.fire("pointerdown", down); v.el.fire("pointermove", { clientX: 30, clientY: 10 }); v.el.fire("keydown", { key: "Escape", code: "Escape" });
    v.el.fire("pointermove", { clientX: 60, clientY: 10 }); v.el.fire("pointerup", { clientX: 60, clientY: 10 });
    expect(v.log).toEqual(["start 10,10", "move 20,0", "end false"]); expect(v.changes()).toBe(0);
  });
  it("with nothing under the pointer the drag turns the view as before (orbit) or is left to the app (select)", () => {
    const o = mk("orbit", false); o.el.fire("pointerdown", down); o.el.fire("pointermove", { clientX: 20, clientY: 10 }); o.el.fire("pointermove", { clientX: 40, clientY: 10 }); o.el.fire("pointerup", {});
    expect(o.log).toEqual(["start 10,10"]); expect(o.changes()).toBeGreaterThan(0); expect(o.ctl.state().yawDeg).not.toBe(home.yawDeg);
    const s = mk("select", false); s.el.fire("pointerdown", down); s.el.fire("pointermove", { clientX: 40, clientY: 10 }); s.el.fire("pointerup", {});
    expect(s.log).toEqual(["start 10,10"]); expect(s.changes()).toBe(0);
  });
});
describe("hingeDragAngle", () => {
  const front: ViewState = { yawDeg: 0, pitchDeg: 0, distance: 100, target: [0, 0, 0], ortho: true }; // looking along -Z: +X right, +Y up
  const base = { view: front, fovDeg: 35, heightPx: 400, pivot: [0, 0, 0] };
  const pxPerUnit = 200 / (100 * Math.tan((35 * Math.PI) / 360));
  it("a point on a hinge that faces the eye follows the pointer", () => {
    // axis toward the eye (+Z), point at +X 10: a right-handed turn moves it up (+Y) = up on screen (dy < 0)
    const a = hingeDragAngle({ ...base, axis: [0, 0, 1], grab: [10, 0, 0], dx: 0, dy: -pxPerUnit }); expect(a).toBeCloseTo((1 / 10) * (180 / Math.PI), 4);
    expect(hingeDragAngle({ ...base, axis: [0, 0, 1], grab: [10, 0, 0], dx: 5, dy: 0 })).toBeCloseTo(0, 6); // sideways: along the radius, no turn
    expect(hingeDragAngle({ ...base, axis: [0, 0, -1], grab: [10, 0, 0], dx: 0, dy: -pxPerUnit })).toBeCloseTo(-a, 6);
  });
  it("stays bounded when the point can only move toward the eye, and is zero on the axis", () => {
    const edge = hingeDragAngle({ ...base, axis: [0, 1, 0], grab: [10, 0, 0], dx: 30, dy: 0 }); expect(Number.isFinite(edge)).toBe(true); expect(Math.abs(edge)).toBeLessThan(0.001);
    const near = hingeDragAngle({ ...base, axis: [0, 1, 0], grab: [9.99, 0, 0.45], dx: 3, dy: 0 }); expect(Math.abs(near)).toBeLessThan(40);
    expect(hingeDragAngle({ ...base, axis: [0, 1, 0], grab: [0, 5, 0], dx: 30, dy: 30 })).toBe(0);
  });
  it("in perspective a nearer point needs more pixels for the same turn", () => {
    const persp = { ...base, view: { ...front, ortho: false } };
    const far = hingeDragAngle({ ...persp, axis: [0, 0, 1], grab: [10, 0, -40], dx: 0, dy: -10 }), nearer = hingeDragAngle({ ...persp, axis: [0, 0, 1], grab: [10, 0, 40], dx: 0, dy: -10 });
    expect(far).toBeGreaterThan(nearer); expect(nearer).toBeGreaterThan(0);
  });
});

describe("projectView", () => {
  const front: ViewState = { yawDeg: 0, pitchDeg: 0, distance: 100, target: [0, 0, 0], ortho: false };
  it("the target lands in the middle", () => { const q = projectView(front, 35, 400, 200, [0, 0, 0])!; expect(q.x).toBeCloseTo(200, 6); expect(q.y).toBeCloseTo(100, 6); expect(q.depth).toBeCloseTo(100, 6); });
  it("right of the target is right in the picture, above it is higher up (smaller y)", () => { const q = projectView(front, 35, 400, 200, [10, 10, 0])!; expect(q.x).toBeGreaterThan(200); expect(q.y).toBeLessThan(100); });
  it("both projections draw a point at the target depth in the same place", () => { const a = projectView(front, 35, 400, 200, [10, 5, 0])!, b = projectView({ ...front, ortho: true }, 35, 400, 200, [10, 5, 0])!; expect(a.x).toBeCloseTo(b.x, 6); expect(a.y).toBeCloseTo(b.y, 6); });
  it("a farther point is smaller in perspective, the same size in orthographic", () => { const near = projectView(front, 35, 400, 200, [10, 0, 0])!, far = projectView(front, 35, 400, 200, [10, 0, -100])!; expect(far.x - 200).toBeLessThan(near.x - 200); const o1 = projectView({ ...front, ortho: true }, 35, 400, 200, [10, 0, 0])!, o2 = projectView({ ...front, ortho: true }, 35, 400, 200, [10, 0, -100])!; expect(o2.x).toBeCloseTo(o1.x, 6); });
  it("a point behind the camera is not drawn in perspective", () => { expect(projectView(front, 35, 400, 200, [0, 0, 200])).toBeNull(); });
  it("agrees with the camera: the camera position itself is not drawn, the turned view keeps the target in the middle", () => { const s: ViewState = { yawDeg: 40, pitchDeg: 20, distance: 80, target: [5, 6, 7], ortho: false }; const q = projectView(s, 35, 300, 300, [5, 6, 7])!; expect(q.x).toBeCloseTo(150, 6); expect(q.y).toBeCloseTo(150, 6); expect(projectView(s, 35, 300, 300, viewCamera(s, 35).position)).toBeNull(); });
});

describe("navigation gizmo helpers, Fit and glide", () => {
  it("clicking the axis already shown goes to the opposite side", () => {
    const f = clickAxis(home, "front"); expect(axisNameOf(f)).toBe("front");
    expect(axisNameOf(clickAxis(f, "front"))).toBe("back"); expect(axisNameOf(clickAxis(clickAxis(f, "front"), "front"))).toBe("front");
    for (const a of Object.keys(OPPOSITE_AXIS) as (keyof typeof OPPOSITE_AXIS)[]) expect(OPPOSITE_AXIS[OPPOSITE_AXIS[a]]).toBe(a);
  });
  it("lerpView turns by the shorter way and keeps the ends", () => {
    const a = { ...home, yawDeg: 170 }, b = { ...home, yawDeg: -170, distance: 400 };
    expect(lerpView(a, b, 0).yawDeg).toBeCloseTo(170, 6); expect(lerpView(a, b, 1).yawDeg).toBeCloseTo(-170, 6);
    expect(Math.abs(lerpView(a, b, 0.5).yawDeg)).toBeCloseTo(180, 6); expect(lerpView(a, b, 0.5).distance).toBeCloseTo(200, 6);
  });
  it("Fit frames the whole scene (Home key and fit()), direction kept; without bounds it goes home", () => {
    const el = fake(), keys = fake(), bounds = { center: [10, 5, -3] as [number, number, number], radius: 4 };
    const c = attachViewport3D(el, { home, keys, bounds: () => bounds, easeMs: 0, onChange: () => {} });
    c.set({ ...home, yawDeg: 90, distance: 7 }); c.fit();
    expect(c.state().target).toEqual(bounds.center); expect(c.state().yawDeg).toBe(90); expect(c.state().distance * Math.sin((17.5 * Math.PI) / 180)).toBeCloseTo(4 * 1.15, 6);
    c.set({ ...home, distance: 7 }); el.fire("pointerenter"); keys.fire("keydown", key("Home")); expect(c.state().target).toEqual(bounds.center);
    const d = attachViewport3D(fake(), { home, easeMs: 0, onChange: () => {} }); d.set({ ...home, yawDeg: 1 }); d.fit(); expect(d.state().yawDeg).toBe(home.yawDeg);
  });
  it("glides over frames and a drag stops it", () => {
    const el = fake(); const frames: ((t: number) => void)[] = []; let n = 0;
    const c = attachViewport3D(el, { home, easeMs: 100, raf: (f) => { frames.push(f); }, onChange: () => { n++; } });
    c.axis("top"); expect(frames.length).toBe(1); frames.shift()!(0); expect(c.state().pitchDeg).toBeCloseTo(home.pitchDeg, 6);
    frames.shift()!(50); expect(c.state().pitchDeg).toBeGreaterThan(home.pitchDeg); expect(c.state().pitchDeg).toBeLessThan(90);
    el.fire("pointerdown", { button: 1, clientX: 0, clientY: 0 }); el.fire("pointermove", { clientX: 5, clientY: 0 });
    const y = c.state().yawDeg; while (frames.length) frames.shift()!(200); expect(c.state().yawDeg).toBe(y);
    c.axis("top"); frames.shift()!(0); frames.shift()!(500); expect(axisNameOf(c.state())).toBe("top"); expect(c.state().ortho).toBe(true);
  });
  it("rightButton pan: the right button pans only when asked, the left one still orbits", () => {
    const run = (more: object) => { const el = fake(), c = attachViewport3D(el, { home, easeMs: 0, onChange: () => {}, ...more });
      el.fire("pointerdown", { button: 2, clientX: 0, clientY: 0 }); el.fire("pointermove", { clientX: 10, clientY: 0 }); el.fire("pointerup"); return c.state(); };
    expect(run({}).target).toEqual([0, 0, 0]); const s = run({ rightButton: "pan" }); expect(s.target).not.toEqual([0, 0, 0]); expect(s.yawDeg).toBe(40);
  });
  it("zoom() and pan() for the gizmo handles", () => {
    const c = attachViewport3D(fake(), { home, easeMs: 0, onChange: () => {} }); c.zoom(2); expect(c.state().distance).toBe(200); c.pan(10, 0); expect(c.state().target).not.toEqual([0, 0, 0]);
  });
});
