import { describe, it, expect } from "vitest";
import { validateScenario } from "../../packages/demo/src";
import { nagiScenario } from "./demo-scenario";
describe("nagi auto demo scenario", () => {
  it("is a valid nodebase.demo/1 scenario with both languages, at all three depths", () => {
    expect(validateScenario(nagiScenario, { tools: { get: { risk: "read" } } })).toEqual([]);
    const depths = new Set(nagiScenario.chapters.flatMap((c) => c.steps.map((s) => s.depth)));
    expect([...depths].sort()).toEqual([1, 2, 3]);
  });
  it("never presses output controls (ARM, E-STOP are only pointed at) and has no tool actions", () => {
    for (const c of nagiScenario.chapters) for (const s of c.steps) { if (s.do) throw new Error(`${s.id} acts`); if (s.target && "testid" in s.target && ["arm", "estop"].includes(s.target.testid)) expect(s.mode).toBe("point"); }
  });
});
