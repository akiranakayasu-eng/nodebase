import { describe, it, expect } from "vitest";
import { createEngine, mulberry32, Registry, type Graph, type NodeTypeDef } from "../../core/src";
import { actuatorPlugin, evaluate, JointEnv, mlpForward, paramCount, trainCem } from "../src";

describe("env", () => {
  it("is deterministic and finishes", () => {
    const run = () => { const e = new JointEnv(); const o = e.reset(1); let d = false, n = 0, rs = 0; while (!d) { const r = e.step(Float32Array.of(0.5, 0.2, 0)); d = r.done; n++; rs += r.reward; } return { len: o.length, n, rs }; };
    const a = run(), b = run();
    expect(a.len).toBe(7); expect(a.n).toBe(66); expect(a).toEqual(b);
  });
});
describe("mlp", () => {
  it("shape and range", () => {
    const sizes = [7, 8, 3]; const r = mulberry32(1); const w = Float32Array.from({ length: paramCount(sizes) }, () => r() * 2 - 1);
    const o = mlpForward(sizes, w, new Float32Array(7).fill(0.3));
    expect(o.length).toBe(3); expect(Array.from(o).every((v) => v >= 0 && v <= 1)).toBe(true);
    expect(paramCount(sizes)).toBe(7 * 8 + 8 + 8 * 3 + 3);
  });
});
describe("trainCem", () => {
  const opts = { sizes: [7, 16, 3], popSize: 24, iters: 12, episodes: 2, seed: 3 };
  it("is deterministic", () => {
    const a = trainCem(opts), b = trainCem(opts);
    expect(Array.from(a.weights)).toEqual(Array.from(b.weights));
  });
  it("beats random policies", () => {
    const t = trainCem(opts);
    const r = mulberry32(99); let rand = 0;
    for (let i = 0; i < 20; i++) { const w = Float32Array.from({ length: paramCount(opts.sizes) }, () => (r() * 2 - 1) * 0.5); rand += evaluate(opts.sizes, w, { episodes: 2, seed: 5 }); }
    rand /= 20;
    expect(evaluate(opts.sizes, t.weights, { episodes: 2, seed: 5 })).toBeGreaterThan(rand);
  });
});
describe("policy node", () => {
  it("runs in the engine", () => {
    const sizes = [7, 4, 3]; const r = mulberry32(2); const weights = Array.from({ length: paramCount(sizes) }, () => r() - 0.5);
    const c: NodeTypeDef = { type: "t.obs", inputs: () => [], outputs: () => [{ name: "out", type: "bundle" }], params: [], evaluate: (x) => { x.outputs.out = new Float32Array(7).fill(0.5); } };
    const g: Graph = { schemaVersion: 1, plugins: [], groups: [], assets: [], nodes: [{ id: "o", type: "t.obs", pos: [0, 0], params: {} }, { id: "p", type: "actuator.policy", pos: [1, 0], params: { sizes, weights } }], edges: [{ from: ["o", "out"], to: ["p", "obs"] }] };
    const reg = new Registry(); reg.registerNodeType(c); reg.use(actuatorPlugin);
    const e = createEngine(g, reg, { dt: 1 / 44, seed: 1 }); e.tick();
    const a = e.output("p", "action") as Float32Array;
    expect(a.length).toBe(3); expect(Array.from(a).every((v) => v >= 0 && v <= 1)).toBe(true);
  });
});

describe("realistic env options", () => {
  const run = (o: object, seed = 1) => { const e = new JointEnv(o); e.reset(seed); let rs = 0, d = false; while (!d) { const r = e.step(Float32Array.of(0.6, 0.3, 0.1)); rs += r.reward; d = r.done; } return rs; };
  it("defaults are the ideal env (unchanged)", () => { expect(run({})).toBe(run({ randomize: 0, quantize: false, delayFrames: 0 })); });
  it("randomize is deterministic per seed but differs from ideal and across seeds", () => {
    const a = run({ randomize: 0.2 }), b = run({ randomize: 0.2 });
    expect(a).toBe(b); expect(a === run({})).toBe(false); expect(a === run({ randomize: 0.2 }, 2)).toBe(false);
  });
  it("delay and quantization change the response", () => {
    expect(run({ delayFrames: 3 }) === run({})).toBe(false);
    expect(run({ quantize: true }) === run({})).toBe(false);
  });
  it("a policy trained with realism still beats random policies under realism", () => {
    const env = { randomize: 0.15, quantize: true, delayFrames: 2 };
    const sizes = [7, 16, 3];
    const t = trainCem({ sizes, popSize: 24, iters: 12, episodes: 2, seed: 4, envOpts: env });
    const r = mulberry32(77); let rand = 0;
    for (let i = 0; i < 20; i++) { const w = Float32Array.from({ length: paramCount(sizes) }, () => (r() * 2 - 1) * 0.5); rand += evaluate(sizes, w, { episodes: 2, seed: 9, envOpts: env }); }
    expect(evaluate(sizes, t.weights, { episodes: 2, seed: 9, envOpts: env })).toBeGreaterThan(rand / 20);
  });
});
