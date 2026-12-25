import { describe, expect, it } from "vitest";
import { mapRowEdited, typesText } from "../src";

describe("map table and typing", () => {
  it("a row counts as changed when its source, switch, offset or gain is not the default", () => {
    const r = { source: "a", defaultSource: "a", on: true, offset: 0, gain: 1 };
    expect(mapRowEdited(r)).toBe(false);
    for (const x of [{ source: "b" }, { on: false }, { offset: 3 }, { gain: 0.9 }]) expect(mapRowEdited({ ...r, ...x })).toBe(true);
  });
  it("only an input that holds text keeps the keys (undo after pressing a checkbox or a slider goes to the graph)", () => {
    expect(typesText({ tagName: "INPUT", type: "text" })).toBe(true); expect(typesText({ tagName: "INPUT", type: "number" })).toBe(true); expect(typesText({ tagName: "TEXTAREA" })).toBe(true);
    expect(typesText({ tagName: "INPUT", type: "checkbox" })).toBe(false); expect(typesText({ tagName: "INPUT", type: "range" })).toBe(false); expect(typesText({ tagName: "BUTTON" })).toBe(false); expect(typesText(null)).toBe(false);
  });
});
