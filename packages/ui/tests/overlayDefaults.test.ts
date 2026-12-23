import { describe, expect, it } from "vitest";
import { overlayDefaultsDiff } from "../src/overlayDefaults";

describe("overlayDefaultsDiff (Overlays menu: Defaults button)", () => {
  const d = { on: { flesh: true, ghost: false, missing: true }, values: { opacity: 100, gone: 5 } };
  it("is empty when every row is at its default", () => {
    expect(overlayDefaultsDiff({ flesh: true, ghost: false }, { opacity: 100 }, d)).toEqual({ on: {}, values: {}, any: false });
  });
  it("lists only the rows that differ, and ignores rows the menu does not have", () => {
    expect(overlayDefaultsDiff({ flesh: false, ghost: false, extra: true }, { opacity: 40 }, d)).toEqual({ on: { flesh: true }, values: { opacity: 100 }, any: true });
  });
  it("works with only toggles or only sliders", () => {
    expect(overlayDefaultsDiff({ a: false }, {}, { on: { a: true } }).any).toBe(true);
    expect(overlayDefaultsDiff({}, { s: 1 }, { values: { s: 1 } }).any).toBe(false);
  });
});
