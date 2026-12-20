import { describe, it, expect } from "vitest";
import { validateScenario } from "../../packages/demo/src";
import { choreoScenario } from "./demo-scenario";
import { catalogTestids } from "./demo";
describe("Choreo Scope auto demo scenario", () => {
  it("is a valid nodebase.demo/1 scenario with both languages, at all three depths", () => {
    expect(validateScenario(choreoScenario, { tools: {}, testids: new Set(catalogTestids) })).toEqual([]);
    expect([...new Set(choreoScenario.chapters.flatMap((c) => c.steps.map((s) => s.depth)))].sort()).toEqual([1, 2, 3]);
  });
  it("never opens a file dialog or downloads: Load… and CSV are only pointed at; no tool actions", () => {
    for (const c of choreoScenario.chapters) for (const s of c.steps) {
      if (s.do && "tool" in s.do) throw new Error(`${s.id} calls a tool`);
      if (s.target && "testid" in s.target && ["choreo-load", "choreo-csv"].includes(s.target.testid)) expect(s.mode).toBe("point");
      if (s.do && "testid" in s.do) expect(["choreo-load", "choreo-csv"]).not.toContain(s.do.testid);
    }
  });
});
