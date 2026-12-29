import { describe, it, expect } from "vitest";
import { panBy, orbitBy } from "@nodebase/ui-model";
import { surfacePoints } from "../src/surfaces";
import { HOME_CAM, homeView, projectSwarmView, projectSwarm, singleCurve, tentacleEnds, VIEW_LEN, type SwarmData } from "../src/swarmview";
const data = (kind: "plane" | "wave" | "bunny", n: number, tx = 0, ty = 0): SwarmData => { const p = surfacePoints(kind, n, 20); return { ...p, tipX: new Float32Array(p.x.length).fill(tx), tipY: new Float32Array(p.x.length).fill(ty) }; };
describe("swarm view", () => {
  it("an unbent tentacle stands VIEW_LEN along its normal; a bent one is displaced sideways by tip/110*VIEW_LEN", () => {
    const a = tentacleEnds(data("plane", 4), 0); expect(Math.abs(a[4] - a[1] - VIEW_LEN)).toBeLessThan(1e-6); expect(Math.abs(a[3] - a[0])).toBeLessThan(1e-6);
    const b = tentacleEnds(data("plane", 4, 11, 0), 0); expect(Math.abs(Math.hypot(b[3] - a[3], b[5] - a[5]) - (11 / 110) * VIEW_LEN)).toBeLessThan(1e-6);
  });
  it("projects 3000 bunny tentacles inside the canvas and reports bend 0..1", () => {
    const d = data("bunny", 3000, 6.5, 0), r = projectSwarm(d, HOME_CAM, 800, 600, 13);
    expect(r.lines.length).toBe(3000 * 4); expect(Math.abs(r.bend[0] - 0.5)).toBeLessThan(1e-6);
    for (let i = 0; i < r.lines.length; i++) { expect(Number.isFinite(r.lines[i])).toBe(true); }
    let inside = 0; for (let i = 0; i < 3000; i++) if (r.lines[i * 4] > 0 && r.lines[i * 4] < 800 && r.lines[i * 4 + 1] > 0 && r.lines[i * 4 + 1] < 600) inside++; expect(inside).toBe(3000);
  });
});
import { createEngine, Registry, type Graph } from "../../core/src";
import { actuatorPlugin } from "../src";
describe("wave4 -> swarm on the bunny", () => {
  it("the wave makes tips move, all outputs line up for the view", () => {
    const sw = { count: 1500, cols: 40, surface: 2 };
    const g: Graph = { schemaVersion: 1, plugins: [], groups: [], assets: [], nodes: [{ id: "swarm", type: "actuator.swarm", pos: [0, 0], params: { ...sw, variation: 0.1 } }, { id: "w", type: "actuator.wave4", pos: [0, 1], params: { ...sw, periodS: 4, wavelength: 0.6, angleDeg: 30 } }], edges: [{ from: ["w", "drive"], to: ["swarm", "drive"] }] };
    const reg = new Registry(); reg.use(actuatorPlugin);
    const e = createEngine(g, reg, { dt: 1 / 44, seed: 1 }); for (let i = 0; i < 100; i++) e.tick();
    const tx = e.output("swarm", "tipX") as Float32Array, pz = e.output("swarm", "posZ") as Float32Array, nx = e.output("swarm", "nx") as Float32Array;
    expect(tx.length).toBe(1500); expect(pz.length).toBe(1500); expect(nx.length).toBe(1500);
    expect(tx.some((v) => Math.abs(v) > 2)).toBe(true);
  });
});

describe("singleCurve", () => {
  it("ends at the tip offset, root at origin", () => {
    const c = singleCurve(13, 110, 8);
    expect(c[0]).toBe(0); expect(c[1]).toBe(0);
    expect(c[16]).toBeCloseTo(13, 3);
    expect(c[17]).toBeGreaterThan(105);
  });
  it("is straight with no bend", () => { const c = singleCurve(0); expect(c[c.length - 2]).toBe(0); });
  it("the base's pan makes the scene follow the pointer (same convention as the stage view), and its orbit turns it", () => {
    const d = data("plane", 9), a = projectSwarm(d, HOME_CAM, 800, 600), b = projectSwarm(d, panBy(HOME_CAM, 30, 0, 600), 800, 600), c = projectSwarm(d, panBy(HOME_CAM, 0, 20, 600), 800, 600);
    expect(b.lines[0] - a.lines[0]).toBeCloseTo(30, 0); expect(b.lines[1] - a.lines[1]).toBeCloseTo(0, 0);
    expect(c.lines[1] - a.lines[1]).toBeCloseTo(20, 0); // pointer down = scene down
    const o = projectSwarm(d, orbitBy(HOME_CAM, 50, 0), 800, 600); expect(Math.abs(o.lines[0] - a.lines[0]) > 1).toBe(true);
  });
});
import { driverMismatch } from "../src/swarmview";
describe("driver / swarm mismatch warning", () => {
  const api = (d: number, n: number) => ({ getOutput: (id: string) => (id === "swarm.wave" ? new Float32Array(d) : new Float32Array(n)) });
  it("is quiet when the drive is 4 wires per tentacle and warns otherwise", () => {
    expect(driverMismatch(api(4000, 1000))).toBe(false);
    expect(driverMismatch(api(2000, 1000))).toBe(true);
  });
});

describe("standard viewport (ui-core): the home view frames the whole swarm", () => {
  for (const kind of ["plane", "wave", "bunny"] as const) for (const [w, h] of [[800, 600], [1200, 400], [500, 700]] as [number, number][]) it(`${kind} ${w}x${h}: every tentacle end is inside the canvas`, () => {
    const d = data(kind, 1500, 5, 0), r = projectSwarmView(d, homeView(d, w / h), w, h, 13);
    for (let i = 0; i < r.lines.length; i++) expect(r.lines[i], `${kind} ${i}`).toBeGreaterThanOrEqual(-1);
    for (let i = 0; i < r.bend.length; i++) { expect(r.lines[i * 4]).toBeLessThanOrEqual(w + 1); expect(r.lines[i * 4 + 1]).toBeLessThanOrEqual(h + 1); expect(r.lines[i * 4 + 2]).toBeLessThanOrEqual(w + 1); expect(r.lines[i * 4 + 3]).toBeLessThanOrEqual(h + 1); }
  });
});
