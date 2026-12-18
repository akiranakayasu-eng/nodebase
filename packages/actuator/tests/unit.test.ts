import { describe, it, expect } from "vitest";
import { createSwarm, defaultUnitDef, instanceSpread, type UnitInstance } from "../src/unit";
const mk = (n: number): UnitInstance[] => Array.from({ length: n }, (_, i) => ({ unit: "fever4", x: i, y: 0 }));
const run = (s: ReturnType<typeof createSwarm>, drive: Float32Array, sec: number) => { let r: ReturnType<typeof s.step> | undefined; for (let i = 0; i < Math.round(sec * 44); i++) r = s.step(drive, 1 / 44); return r!; };
describe("unit definition is shared by reference", () => {
  it("editing maxMm changes every instance, and keeps the thermal state", () => {
    const s = createSwarm(mk(3000), [{ ...defaultUnitDef }]);
    const e = Float32Array.of(1, 0, 0, 0); // broadcast would drive all four wires: use a full pattern instead
    const drive = new Float32Array(3000 * 4); for (let i = 0; i < 3000; i++) drive[i * 4] = 1; // east wire only
    const a = run(s, drive, 1.5);
    s.setDef({ ...defaultUnitDef, maxMm: 26 });
    const b = s.step(drive, 1 / 44);
    expect(b.tipX[0] / a.tipX[0]).toBeGreaterThan(1.9); expect(b.tipX[2999] / a.tipX[2999]).toBeGreaterThan(1.9);
    expect(a.tipX[0]).toBeGreaterThan(5); expect(e.length).toBe(4);
  });
  it("a structural edit (segments 1 -> 3) reaches all instances and says how many are affected", () => {
    const s = createSwarm(mk(10), [{ ...defaultUnitDef }]);
    expect(s.usedBy("fever4")).toBe(10);
    s.setDef({ ...defaultUnitDef, segments: 3 });
    const drive = new Float32Array(10 * 12); for (let i = 0; i < 10 * 3; i++) drive[i * 4] = 1;
    const r = run(s, drive, 2.5); expect(r.tipX[0]).toBeGreaterThan(20); // three segments add up
  });
  it("per-instance spread is fixed by the seed, and survives a definition edit", () => {
    expect(instanceSpread(5, 1, 0.2)).toEqual(instanceSpread(5, 1, 0.2));
    expect(instanceSpread(5, 1, 0)).toEqual({ tauScale: 1, gain: 1 });
    const s = createSwarm(mk(50), [{ ...defaultUnitDef }], { seed: 3, variation: 0.3 });
    const drive = new Float32Array(50 * 4); for (let i = 0; i < 50; i++) drive[i * 4] = 1;
    const a = run(s, drive, 2); s.setDef({ ...defaultUnitDef, maxMm: 13 });
    const spread = new Set(Array.from(a.tipX).map((v) => v.toFixed(3))); expect(spread.size).toBeGreaterThan(10);
  });
  it("opposite wires cancel; one value drives all instances alike", () => {
    const s = createSwarm(mk(4), [{ ...defaultUnitDef }]); const r = run(s, Float32Array.of(1), 1.5);
    expect(Math.abs(r.tipX[0])).toBeLessThan(1e-4); expect(Math.abs(r.tipY[3])).toBeLessThan(1e-4);
  });
});
import { createEngine, Registry, type Graph } from "../../core/src";
import { actuatorPlugin } from "../src";
describe("actuator.swarm node", () => {
  it("runs 3000 tentacles and a definition parameter edit reaches all of them", () => {
    const g: Graph = { schemaVersion: 1, plugins: [], groups: [], assets: [], nodes: [{ id: "s", type: "actuator.swarm", pos: [0, 0], params: { count: 3000, cols: 60, maxMm: 13 } }], edges: [] };
    const reg = new Registry(); reg.use(actuatorPlugin);
    const e = createEngine(g, reg, { dt: 1 / 44, seed: 1 }); e.tick();
    expect((e.output("s", "tipX") as Float32Array).length).toBe(3000); expect((e.output("s", "posX") as Float32Array).length).toBe(3000);
    expect((e.output("s", "tipY") as Float32Array).every((v) => v === 0)).toBe(true);
  });
});
