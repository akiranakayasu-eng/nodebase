import { describe, expect, it } from "vitest";
import { validateScenario, validateScenarioText, planDepth, shownSteps, synthValue, pickPath, DEMO_SCHEMA, type DemoScenario, type SynthDef } from "../src";

const bi = (t: string) => ({ en: t, ja: t });
const ok = (): DemoScenario => ({ schema: DEMO_SCHEMA, id: "grasp-cup", title: bi("Grasp"), project: "sample:cup", forbid: [{ testid: "connect-toggle" }], chapters: [
  { id: "open", title: bi("Open"), steps: [
    { id: "s1", depth: 1, say: bi("view"), target: { testid: "panel-view" } },
    { id: "s2", depth: 2, say: bi("bend"), target: { testid: "joint" }, do: { tool: "hand.set", args: { v: 1 } }, expect: { tool: "hand.get", equals: 1 } },
    { id: "s3", depth: 3, say: bi("tune"), do: { ui: "type", testid: "gain", text: "0.6" }, hold: 2000 },
    { id: "s4", depth: 3, say: bi("look"), mode: "point", target: { testid: "connect-toggle" } } ] } ] });
const codes = (s: unknown, c?: Parameters<typeof validateScenario>[1]) => validateScenario(s, c).map((i) => i.code);

describe("validateScenario", () => {
  it("accepts a good scenario", () => { expect(validateScenario(ok())).toEqual([]); });
  it("needs both languages everywhere", () => { const s = ok(); (s.chapters[0].steps[0].say as { ja: string }).ja = ""; expect(validateScenario(s).map((i) => i.path)).toContain("chapters[0].steps[0].say.ja"); });
  it("rejects wrong schema, duplicate ids and a bad depth", () => { const s = ok() as unknown as Record<string, any>; s.schema = "x"; s.chapters[0].steps[1].id = "s1"; s.chapters[0].steps[2].depth = 4; expect(codes(s)).toEqual(expect.arrayContaining(["schema", "duplicate", "depth"])); });
  it("a point step cannot do, and a forbidden testid cannot be acted on", () => {
    const a = ok(); a.chapters[0].steps[3].do = { ui: "click", testid: "connect-toggle" }; expect(codes(a)).toEqual(expect.arrayContaining(["point-do"]));
    const b = ok(); b.chapters[0].steps[2].do = { ui: "click", testid: "connect-toggle" }; expect(codes(b)).toContain("forbidden");
  });
  it("device tools are refused; unknown tools and testids are reported when the app supplies them", () => {
    const tools = { "hand.set": { risk: "edit" as const }, "hand.get": { risk: "read" as const }, "hand.go": { risk: "device" as const } };
    expect(codes(ok(), { tools, testids: new Set(["panel-view", "joint", "gain", "connect-toggle"]) })).toEqual([]);
    const s = ok(); s.chapters[0].steps[1].do = { tool: "hand.go" }; expect(codes(s, { tools })).toContain("device-tool");
    const t = ok(); t.chapters[0].steps[1].do = { tool: "nope" }; expect(codes(t, { tools })).toContain("unknown-tool");
    expect(codes(ok(), { testids: new Set(["x"]) })).toContain("unknown-testid");
  });
  it("checks wait, hold and synthetic inputs", () => {
    const s = ok() as unknown as Record<string, any>; s.chapters[0].steps[0].wait = { frames: 120 }; s.chapters[0].steps[0].hold = -1; s.inputs = { beat: { synth: "beat", bpm: 0 }, x: { synth: "curve", points: [[0, 0]] }, v: { synth: "path", points: [[0, 0], [1, 1]], loop: true } };
    const c = validateScenario(s).map((i) => i.path); expect(c).toEqual(expect.arrayContaining(["chapters[0].steps[0].hold", "inputs.beat.bpm", "inputs.x.points"])); expect(c.some((p) => p.startsWith("inputs.v"))).toBe(false);
  });
  it("reports JSON syntax errors and non-objects", () => { expect(validateScenarioText("{").issues[0].code).toBe("json"); expect(validateScenarioText(JSON.stringify(ok())).scenario?.id).toBe("grasp-cup"); expect(codes(null)).toEqual(["type"]); });
});
describe("expect.path", () => {
  it("picks a value out of a tool result and validates the path", () => {
    expect(pickPath({ box: { colour: [1, 2, 3] }, items: [{ v: 5 }] }, "box.colour[1]")).toBe(2); expect(pickPath({ items: [{ v: 5 }] }, "items.0.v")).toBe(5); expect(pickPath({ a: 1 }, "b.c")).toBeUndefined(); expect(pickPath(7)).toBe(7);
    const s = ok(); s.chapters[0].steps[1].expect = { tool: "hand.get", path: "a b", equals: 1 }; expect(codes(s)).toContain("path");
    const t = ok(); t.chapters[0].steps[1].expect = { tool: "hand.get", path: "box.colour[0]", equals: 1 }; expect(codes(t)).toEqual([]);
  });
});
describe("planDepth", () => {
  it("shows steps up to the depth; deeper steps that act are applied silently, those that only show are skipped", () => {
    expect(planDepth(ok(), 1).map((p) => p.play)).toEqual(["show", "apply", "apply", "skip"]);
    expect(planDepth(ok(), 2).map((p) => p.play)).toEqual(["show", "show", "apply", "skip"]);
    expect(shownSteps(ok(), 3).length).toBe(4);
  });
  it("a chapter can be played deeper than the rest", () => { expect(shownSteps(ok(), 1, { open: 3 }).length).toBe(4); });
});
describe("synthValue", () => {
  it("beat peaks on each beat", () => { const d = { synth: "beat", bpm: 120 } as const; expect(synthValue(d, 0)).toBe(1); expect(synthValue(d, 0.5)).toBe(1); expect(synthValue(d, 0.4)).toBe(0); });
  it("curve interpolates and holds the ends; path moves along the points and loops", () => {
    const c: SynthDef = { synth: "curve", points: [[0, 0], [2, 1]] }; expect(synthValue(c, 1)).toBeCloseTo(0.5); expect(synthValue(c, 9)).toBe(1);
    const p: SynthDef = { synth: "path", points: [[0, 0], [1, 0]], period: 2 }; expect(synthValue(p, 1)).toEqual([0.5, 0]);
    const l: SynthDef = { synth: "path", points: [[0, 0], [1, 0]], period: 2, loop: true }; expect((synthValue(l, 2.5) as [number, number])[0]).toBeCloseTo(0.5);
  });
});
