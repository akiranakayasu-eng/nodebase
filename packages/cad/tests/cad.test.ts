import { describe, expect, it } from "vitest";
import { RecipeBuilder, canonicalJson, deviation, f32FromBase64, recipeHash, validateRecipe, type V3 } from "../src";
import { nodeEngine } from "../src/node";

const ring = (z: number, r: number, n = 12): V3[] => Array.from({ length: n }, (_, i) => [r * Math.cos((2 * Math.PI * i) / n), r * Math.sin((2 * Math.PI * i) / n), z] as V3);

describe("recipe", () => {
  it("finds missing nodes, short sections and cycles", () => {
    const b = new RecipeBuilder(); const l = b.loft([ring(0, 5), ring(10, 5)], "body"); b.cut(l, "nope", "c"); b.output("x", "c");
    expect(validateRecipe(b.build()).join()).toMatch(/no node nope/);
    const r = new RecipeBuilder().build(); r.nodes = { a: { op: "ref", of: "b" }, b: { op: "ref", of: "a" } }; r.outputs = { a: "a" };
    expect(validateRecipe(r).join()).toMatch(/cycle/);
    const s = new RecipeBuilder(); s.loft([ring(0, 5, 2), ring(1, 5)], "l"); s.output("l", "l"); expect(validateRecipe(s.build()).join()).toMatch(/section 0/);
  });
  it("hash ignores key order and float noise", () => {
    expect(canonicalJson({ b: 1, a: [0.1 + 0.2] })).toBe(canonicalJson({ a: [0.3], b: 1 }));
    const a = new RecipeBuilder(); a.sphere([0, 0, 0], 3, "s"); a.output("s", "s");
    const b = new RecipeBuilder(); b.sphere([0, 0, 1e-9], 3, "s"); b.output("s", "s");
    expect(recipeHash(a.build())).toBe(recipeHash(b.build()));
  });
});

describe("mesh", () => {
  it("decodes base64 float32", () => { const f = new Float32Array([1.5, -2, 3.25]); const b = Buffer.from(f.buffer).toString("base64"); expect([...f32FromBase64(b)]).toEqual([1.5, -2, 3.25]); });
  it("deviation of a point above a triangle is its height", () => {
    const tri = { positions: new Float32Array([0, 0, 0, 10, 0, 0, 0, 10, 0]), indices: new Uint32Array([0, 1, 2]) };
    const pts = { positions: new Float32Array([1, 1, 2, 20, 0, 0]), indices: new Uint32Array() };
    const d = deviation(pts, tri, 30); expect(d[0]).toBeCloseTo(2, 5); expect(d[1]).toBeCloseTo(10, 5);
  });
});

// With the helper program built (packages/cad/native, CI job "cad-helper"): NODEBASE_CAD_HELPER=<path> npx vitest run packages/cad
const eng = nodeEngine();
describe.skipIf(!eng)("helper (Open CASCADE)", () => {
  it("lofts, fuses a ball, rounds the seam, and writes STEP", async () => {
    const b = new RecipeBuilder(); const body = b.loft([ring(0, 6), ring(10, 6.5), ring(20, 6)], "body");
    const ball = b.sphere([0, 0, 20], 5.5, "ball"); const u = b.union(body, ball, "u");
    const half = b.halfspace([0, 0, 23], [0, 0, 1], "half"); const cut = b.intersect(u, half, "cut");
    b.filletNear(cut, [0, 0, 23], { reach: 10, radii: [0.8, 0.5] }, "round"); b.output("part", "round");
    const r = await eng!.evaluate(b.build(), { step: ["part"] });
    const p = r.parts.part; expect(p.valid).toBe(true); expect(p.solids).toBe(1);
    expect(p.volume).toBeGreaterThan(2000); expect(p.volume).toBeLessThan(3200);
    expect(p.indices.length % 3).toBe(0); expect(p.positions.length).toBeGreaterThan(300);
    expect(p.log.join()).toMatch(/round:(\d+@0\.\d|(\d+)\/\2$)/); // all sharp edges rounded, at once or one by one
    expect(new TextDecoder().decode(r.step.part.subarray(0, 13))).toBe("ISO-10303-21;");
    const v = await eng!.version(); expect(v?.occt).toMatch(/^7\./);
  }, 60_000);
  it("reports a bad recipe as an error, not a crash", async () => {
    const b = new RecipeBuilder(); b.add({ op: "sphere", center: [0, 0, 0], r: 2 }, "s"); b.output("s", "s"); const r = b.build();
    (r.nodes.s as { op: string }).op = "teapot"; await expect(eng!.evaluate(r)).rejects.toThrow(/unknown op/);
    const ok = new RecipeBuilder(); ok.sphere([0, 0, 0], 2, "s"); ok.output("s", "s"); expect((await eng!.evaluate(ok.build())).parts.s.valid).toBe(true);
  }, 60_000);
});
