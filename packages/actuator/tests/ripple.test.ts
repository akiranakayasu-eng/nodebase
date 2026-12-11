import { describe, it, expect } from "vitest";
import { createEngine, Registry, type Graph } from "../../core/src";
import { actuatorPlugin, gridPositions, rippleValue } from "../src";

const dt = 1 / 44;
const g = (extra: Partial<Graph> = {}): Graph => ({ schemaVersion: 1, plugins: [], groups: [], assets: [],
  nodes: [
    { id: "g", type: "actuator.grid", pos: [0, 0], params: { cols: 5, rows: 3 } },
    { id: "r", type: "actuator.ripple", pos: [1, 0], params: { speed: 0.5, width: 0.1, decay: 0 } },
    { id: "s", type: "actuator.sma", pos: [2, 0], params: {} },
  ],
  edges: [{ from: ["g", "x"], to: ["r", "x"] }, { from: ["g", "y"], to: ["r", "y"] }, { from: ["r", "drive"], to: ["s", "drive"] }], ...extra });
const reg = () => { const r = new Registry(); r.use(actuatorPlugin); return r; };

describe("layout", () => {
  it("grid positions", () => {
    const p = gridPositions(4, 3);
    expect(p.x.length).toBe(12); expect(p.x[0]).toBe(0); expect(p.x[3]).toBe(1); expect(p.y[0]).toBe(0); expect(p.y[11]).toBe(1);
    expect(gridPositions(1, 1).x[0]).toBe(0.5);
  });
  it("ripple value: zero before arrival, peak on the ring, fades", () => {
    expect(rippleValue(0.5, 0, 0.5, 0.1, 0)).toBeLessThan(1e-6);
    expect(rippleValue(0.5, 1, 0.5, 0.1, 0)).toBeCloseTo(1, 6);
    expect(rippleValue(0.5, 1, 0.5, 0.1, 2)).toBeLessThan(rippleValue(0.5, 1, 0.5, 0.1, 0));
    expect(rippleValue(0.5, -1, 0.5, 0.1, 0)).toBe(0);
  });
});
describe("ripple node in the engine", () => {
  it("a ring moves outward from the centre across the grid", () => {
    const e = createEngine(g(), reg(), { dt, seed: 1 });
    e.runSteps(Math.round(1.0 / dt) + 1); // ~1 s: ring radius ~0.5 -> corners / edges lit, centre dark
    const d = e.output("r", "drive") as Float32Array;
    expect(d.length).toBe(15);
    const centre = d[1 * 5 + 2], edge = d[1 * 5 + 0];
    expect(edge).toBeGreaterThan(centre);
    expect(edge).toBeGreaterThan(0.5);
  });
  it("retriggering restarts the ring", () => {
    const reg2 = reg();
    reg2.registerNodeType({ type: "t.trig", inputs: () => [], outputs: () => [{ name: "out", type: "bundle" }], params: [{ name: "v", default: 0 }], evaluate: (c) => { c.outputs.out = Float32Array.of(c.params.v as number); } });
    const gr = g(); gr.nodes.push({ id: "t", type: "t.trig", pos: [0, 1], params: { v: 0 } }); gr.edges.push({ from: ["t", "out"], to: ["r", "trig"] });
    const e = createEngine(gr, reg2, { dt, seed: 1 });
    e.runSteps(Math.round(1.0 / dt) + 1);
    const before = (e.output("r", "drive") as Float32Array)[5];
    expect(before).toBeGreaterThan(0.5); // ring is at the edge
    e.setParam("t", "v", 1); e.tick();
    const after = (e.output("r", "drive") as Float32Array)[5];
    expect(after).toBeLessThan(0.1); // restarted: ring is back at the centre
  });
  it("same seed gives identical output", () => {
    const a = createEngine(g(), reg(), { dt, seed: 3 }), b = createEngine(g(), reg(), { dt, seed: 3 });
    a.runSteps(50); b.runSteps(50);
    expect(Array.from(a.output("s", "x") as Float32Array)).toEqual(Array.from(b.output("s", "x") as Float32Array));
  });
});
