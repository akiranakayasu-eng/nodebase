import { describe, expect, it } from "vitest";
import { registerValueSteps, stepsFor, stepAt, stepLabel } from "../src/valueSteps";

const steps = [{ value: 0, ja: "グー", en: "Fist" }, { value: 0.25, ja: "チョキ", en: "Scissors" }, { value: 0.5, ja: "パー", en: "Paper" }];
describe("valueSteps", () => {
  it("matches by target or predicate; first wins; remover works", () => {
    const off = registerValueSteps("pose", steps);
    expect(stepsFor({ kind: "value", target: "pose" })).toEqual(steps);
    expect(stepsFor({ kind: "value", target: "other" })).toBeNull();
    expect(stepsFor({ kind: "flag", target: "pose" })).toBeNull();
    expect(stepsFor(undefined)).toBeNull();
    off();
    expect(stepsFor({ kind: "value", target: "pose" })).toBeNull();
    const off2 = registerValueSteps((t) => t.target?.endsWith(".g") === true, steps); expect(stepsFor({ kind: "value", target: "a.g" })).toBe(stepsFor({ kind: "value", target: "b.g" })); off2();
  });
  it("finds a step and labels values", () => {
    expect(stepAt(steps, 0.25)?.en).toBe("Scissors");
    expect(stepAt(steps, 0.3)).toBeNull();
    const f = (n: number) => n.toFixed(2);
    expect(stepLabel(steps, 0.5, f)).toMatch(/Paper|パー/);
    expect(stepLabel(steps, 0.3, f)).toBe("0.30");
    expect(stepLabel(null, 0.3, f)).toBe("0.30");
  });
});
