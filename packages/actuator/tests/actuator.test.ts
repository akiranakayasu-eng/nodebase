import { describe, it, expect } from "vitest";
import { createEngine, Registry, type Graph, type NodeTypeDef } from "../../core/src";
import { actuatorPlugin, defaultSmaParams, DEFAULT_TAU_MECH, stepMech, jointTip, newSmaState, packChannels10, stepSma } from "../src";

declare const performance: { now(): number };
declare const console: { log(...a: unknown[]): void };
const dt = 1 / 44;
const run = (u: (t: number) => number, seconds: number, params = defaultSmaParams) => {
  const s = newSmaState(); const out: { t: number; x: number; ue: number; locked: boolean }[] = [];
  for (let i = 0; i < Math.round(seconds * 44); i++) { const t = i * dt; out.push({ t, ...stepSma(s, u(t), dt, params) }); }
  return out;
};

describe("stepSma", () => {
  it("thermal stage alone (tauMech 0) is a first-order rise under 3 s", () => {
    const r = run(() => 1, 2.9, { ...defaultSmaParams, tauMech: 0 });
    for (const p of r) { expect(p.ue).toBe(1); expect(Math.abs(p.x - (1 - Math.exp(-(p.t + dt)))) ).toBeLessThan(1e-3); }
  });
  it("the body never follows a request in a straight line: it starts from rest, speeds up, then slows down, with no overshoot", () => {
    const r = run(() => 1, 4, { ...defaultSmaParams, tOnMax: 1e9 });
    const v = r.map((p, i) => (i ? (p.x - r[i - 1].x) / dt : 0));
    expect(v[1]).toBeLessThan(0.1 * Math.max(...v)); // starts almost at rest (a first-order lag would start at full speed)
    const peak = v.indexOf(Math.max(...v)); expect(peak).toBeGreaterThan(3); expect(v[v.length - 1]).toBeLessThan(0.2 * v[peak]); // rises then falls
    expect(Math.max(...r.map((p) => p.x))).toBeLessThanOrEqual(1 + 1e-9); // arrives without overshoot
    for (let i = 1; i < r.length; i++) expect(r[i].x).toBeGreaterThanOrEqual(r[i - 1].x - 1e-12);
  });
  it("stepMech is exact: critically damped, and tau 0 means follow at once", () => {
    const a = newSmaState(), b = newSmaState(); a.y = 0; b.y = 0;
    for (let i = 0; i < 100; i++) stepMech(a, 1, 0.01, DEFAULT_TAU_MECH); stepMech(b, 1, 1, DEFAULT_TAU_MECH); // 100 small steps = one big step
    expect(Math.abs(a.y! - b.y!)).toBeLessThan(1e-9);
    expect(stepMech(newSmaState(), 0.7, 0.02, 0)).toBe(0.7);
  });
  it("forces off for 3 s after 3 s of continuous drive, then resumes", () => {
    const r = run(() => 1, 6.5);
    const firstLock = r.findIndex((p) => p.ue === 0);
    expect(Math.abs(firstLock * dt - 3.0)).toBeLessThan(2 * dt);
    const resume = r.findIndex((p, i) => i > firstLock && p.ue === 1);
    expect(Math.abs((resume - firstLock) * dt - 3.0)).toBeLessThan(2 * dt);
    expect(r[firstLock].locked).toBe(true);
  });
  it("does not lock at low drive", () => {
    const r = run(() => 0.05, 10);
    expect(r.every((p) => !p.locked)).toBe(true);
  });
});

describe("joint and channels", () => {
  it("tip", () => {
    const [x, y] = jointTip(1, 0, 0);
    expect(x).toBeCloseTo(20 * Math.cos((150 * Math.PI) / 180), 4); expect(y).toBeCloseTo(20 * Math.sin((150 * Math.PI) / 180), 4);
    const [x2, y2] = jointTip(1, 1, 1);
    expect(Math.abs(x2)).toBeLessThan(1e-4); expect(Math.abs(y2)).toBeLessThan(1e-4);
  });
  it("packChannels10 clamps", () => {
    const o = packChannels10(300, -5, 10, 0, 128, 255);
    expect(o.length).toBe(10); expect(Array.from(o.slice(0, 3))).toEqual([255, 0, 10]);
  });
});

const constN: NodeTypeDef = { type: "t.const", inputs: () => [], outputs: () => [{ name: "out", type: "bundle" }], params: [{ name: "value", default: 1 }, { name: "n", default: 1 }],
  evaluate: (c) => { c.outputs.out = new Float32Array(c.params.n as number).fill(c.params.value as number); } };
const graph = (n: number): Graph => ({ schemaVersion: 1, plugins: [], groups: [], assets: [],
  nodes: [{ id: "c", type: "t.const", pos: [0, 0], params: { value: 1, n } }, { id: "s", type: "actuator.sma", pos: [1, 0], params: {} }],
  edges: [{ from: ["c", "out"], to: ["s", "drive"] }] });
const reg = () => { const r = new Registry(); r.registerNodeType(constN); r.use(actuatorPlugin); return r; };

describe("engine integration", () => {
  it("same seed gives identical output", () => {
    const a = createEngine(graph(4), reg(), { dt, seed: 7 }); const b = createEngine(graph(4), reg(), { dt, seed: 7 });
    a.runSteps(200); b.runSteps(200);
    expect(Array.from(a.output("s", "x") as Float32Array)).toEqual(Array.from(b.output("s", "x") as Float32Array));
  });
  it("bundle of 3000 timing", () => {
    const e = createEngine(graph(3000), reg(), { dt, seed: 1 });
    const t0 = performance.now(); e.runSteps(100);
    console.log(`actuator.sma x3000: ${((performance.now() - t0) / 100).toFixed(3)} ms/step`);
    expect((e.output("s", "x") as Float32Array).length).toBe(3000);
  });
});
