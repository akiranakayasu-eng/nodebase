import { describe, it, expect } from "vitest";
import { validateScenario } from "../../packages/demo/src";
import { herdScenario } from "./demo-scenario";
describe("Herd Studio auto demo scenario", () => {
  it("is valid, bilingual, covers depths 1-3, and never acts", () => {
    expect(validateScenario(herdScenario, { tools: {} })).toEqual([]);
    expect([...new Set(herdScenario.chapters.flatMap((c) => c.steps.map((s) => s.depth)))].sort()).toEqual([1, 2, 3]);
    for (const c of herdScenario.chapters) for (const s of c.steps) { expect(s.do, s.id).toBeUndefined(); expect(s.say.en && s.say.ja, s.id).toBeTruthy(); }
  });
});
