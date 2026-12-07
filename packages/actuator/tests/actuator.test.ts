import { describe, it, expect } from "vitest";
import { createEngine, Registry, type Graph, type NodeTypeDef } from "../../core/src";
import { actuatorPlugin, defaultSmaParams, jointTip, newSmaState, packChannels10, stepSma } from "../src";

declare const performance: { now(): number };
declare const console: { log(...a: unknown[]): void };
const dt = 1 / 44;
const run = (u: (t: number) => number, seconds: number) => {
  const s = newSmaState(); const out: { t: number; x: number; ue: number; locked: boolean }[] = [];
  for (let i = 0; i < Math.round(seconds * 44); i++) { const t = i * dt; out.push({ t, ...stepSma(s, u(t), dt, defaultSmaParams) }); }
  return out;
};

describe("stepSma", () => {
  it("first-order rise under 3 s", () => {
    const r = run(() => 1, 2.9);
    for (const p of r) { expect(p.ue).toBe(1); expect(Math.abs(p.x - (1 - Math.exp(-(p.t + dt)))) ).toBeLessThan(1e-3); }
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
