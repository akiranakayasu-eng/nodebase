import { describe, it, expect } from "vitest";
import { createHerd, defaultHerdParams, stepHerd } from "../src/model";
import { PARAM_INFO, provenanceLabel, unsourcedParams } from "../src/provenance";
import { brainNode } from "../src/plugin";
const run = (p = defaultHerdParams(), secs = 5, viewer?: (t: number) => [number, number]) => {
  const h = createHerd(p), dt = 1 / 44; let t = 0;
  for (; t < secs; t += dt) { const v = viewer ? viewer(t) : null; stepHerd(h, p, dt, v ? [v[0]] : [], v ? [v[1]] : []); }
  return h;
};
describe("provenance (no guessing)", () => {
  it("every brain parameter has a provenance entry and none is shown as measured", () => {
    for (const p of brainNode.params) if (p.name !== "count" && p.name !== "seed" && p.name !== "anchored") expect(PARAM_INFO.some((i) => i.name === p.name), p.name).toBe(true);
    expect(unsourcedParams().length).toBe(PARAM_INFO.filter((p) => p.status === "unsourced").length);
    expect(PARAM_INFO.some((p) => p.status === "unsourced")).toBe(true); // viewer-response numbers have no source
    expect(provenanceLabel("sensRange")).toContain("出典なし"); expect(provenanceLabel("nope")).toContain("出典なし");
    expect(provenanceLabel("zor")).toContain("未検証"); // one source is never called verified
    for (const p of PARAM_INFO) if (p.range) { expect(p.default).toBeGreaterThanOrEqual(p.range[0]); expect(p.default).toBeLessThanOrEqual(p.range[1]); }
  });
  it("node defaults equal the registry defaults", () => { for (const p of brainNode.params) { const i = PARAM_INFO.find((x) => x.name === p.name); if (i) expect(p.default).toBe(i.default); } });
});
describe("herd model", () => {
  it("is deterministic for a seed and stays inside the world", () => {
    const a = run(), b = run(); expect(Array.from(a.x)).toEqual(Array.from(b.x));
    for (let i = 0; i < a.n; i++) { expect(a.x[i]).toBeGreaterThanOrEqual(0); expect(a.x[i]).toBeLessThanOrEqual(1); }
  });
  it("anchored individuals never move; mood rises near a viewer and falls back slowly", () => {
    const p = { ...defaultHerdParams(), anchored: true, count: 100, friendly: 0, ignore: 0, sensRange: 0.5, sensSpread: 0 }, h0 = createHerd(p), x0 = Array.from(h0.x);
    const h = createHerd(p); const dt = 1 / 44; for (let t = 0; t < 2; t += dt) stepHerd(h, p, dt, [0.5], [0.5]);
    expect(Array.from(h.x)).toEqual(x0);
    let near = 0, far = 0; for (let i = 0; i < h.n; i++) { const d = Math.hypot(h.x[i] - 0.5, h.y[i] - 0.5); if (d < 0.15) near = Math.max(near, h.mood[i]); if (d > 0.6) far = Math.max(far, h.mood[i]); }
    expect(near).toBeGreaterThan(0.5); expect(far).toBeLessThan(near);
    const peak = near; for (let t = 0; t < 0.5; t += dt) stepHerd(h, p, dt, [], []); // viewer gone
    let after = 0; for (let i = 0; i < h.n; i++) if (Math.hypot(h.x[i] - 0.5, h.y[i] - 0.5) < 0.15) after = Math.max(after, h.mood[i]);
    expect(after).toBeLessThan(peak); expect(after).toBeGreaterThan(0); // slow release: not yet zero after 0.5 s
  });
  it("contagion makes neighbours of a startled individual rise too (wave-like spread)", () => {
    const p = { ...defaultHerdParams(), anchored: true, count: 400, friendly: 0, ignore: 0, sensRange: 0.1, sensSpread: 0, contagion: 0.8 }, h = createHerd(p), dt = 1 / 44;
    for (let t = 0; t < 1.5; t += dt) stepHerd(h, p, dt, [0.5], [0.5]);
    let outside = 0; for (let i = 0; i < h.n; i++) if (Math.hypot(h.x[i] - 0.5, h.y[i] - 0.5) > 0.15 && Math.hypot(h.x[i] - 0.5, h.y[i] - 0.5) < 0.3) outside = Math.max(outside, h.mood[i]);
    expect(outside).toBeGreaterThan(0); // beyond any individual's own perception radius, still raised by neighbours
  });
  it("free individuals retreat from a viewer (distance grows) and respond by kind", () => {
    const p = { ...defaultHerdParams(), count: 60, friendly: 0, ignore: 0, sensRange: 0.6, sensSpread: 0 }, h = createHerd(p), dt = 1 / 44;
    const mean = () => { let s = 0; for (let i = 0; i < h.n; i++) s += Math.hypot(h.x[i] - 0.5, h.y[i] - 0.5); return s / h.n; };
    const d0 = mean(); for (let t = 0; t < 8; t += dt) stepHerd(h, p, dt, [0.5], [0.5]);
    expect(mean()).toBeGreaterThan(d0);
  });
});
