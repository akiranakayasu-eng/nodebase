import { describe, it, expect } from "vitest";
import { defaultPlatform, solvePlatform, axialMismatch } from "../src/mechanism";
const d = defaultPlatform;
describe("platform mechanism (neck, B)", () => {
  it("turning (z) drives all three units the same way along t", () => {
    const r = solvePlatform(d, [0, 0, 0.3]);
    const ts = r.bendMm.map((b) => b[0]);
    expect(Math.abs(ts[0] - ts[1])).toBeLessThan(1e-6); expect(Math.abs(ts[1] - ts[2])).toBeLessThan(1e-6);
    expect(ts[0]).toBeGreaterThan(5); r.bendMm.forEach((b) => expect(Math.abs(b[1])).toBeLessThan(1e-6));
  });
  it("nodding (about x, the front unit sits at +y) pushes the front unit and the two back units oppositely", () => {
    const r = solvePlatform(d, [0.1, 0, 0]);
    expect(Math.sign(r.bendMm[0][1])).not.toBe(Math.sign(r.bendMm[1][1])); expect(Math.sign(r.bendMm[1][1])).toBe(Math.sign(r.bendMm[2][1]));
  });
  it("small poses are reachable, large ones are scaled back and flagged", () => {
    expect(solvePlatform(d, [0, 0, 0.1]).clipped).toBe(false);
    const big = solvePlatform(d, [0, 0, 1.2]);
    expect(big.clipped).toBe(true); expect(big.scale).toBeLessThan(1);
    big.drive.flat().forEach((x) => { expect(x).toBeLessThanOrEqual(1 + 1e-9); expect(x).toBeGreaterThanOrEqual(0); });
  });
  it("with the tip circle above the centre a pure turn has little axial mismatch compared with a nod", () => {
    const turn = axialMismatch(d, [0, 0, 0.2]).map(Math.abs), nod = axialMismatch(d, [0.2, 0, 0]).map(Math.abs);
    expect(Math.max(...turn)).toBeLessThan(Math.max(...nod));
  });
  it("no rotation -> no drive", () => { expect(solvePlatform(d, [0, 0, 0]).drive.flat().every((x) => x === 0)).toBe(true); });
});
import { actuatorPlugin } from "../src/plugin";
describe("actuator.platform node", () => {
  it("is registered and gives 4 drives per unit", () => {
    const types: Record<string, { evaluate(c: unknown): void }> = {};
    actuatorPlugin.register({ registerNodeType: (n: { type: string; evaluate(c: unknown): void }) => { types[n.type] = n; }, registerPanel() {} } as never);
    const out: Record<string, Float32Array> = {};
    types["actuator.platform"].evaluate({ params: { nodDeg: 0, tiltDeg: 0, turnDeg: 10, n: 3, tipRadiusMm: 20, centerHeightMm: 15, maxMm: 13 }, inputs: {}, outputs: out });
    expect(out.drive.length).toBe(12); expect(out.reach[0]).toBe(1); expect(Math.max(...out.drive)).toBeGreaterThan(0);
  });
});
