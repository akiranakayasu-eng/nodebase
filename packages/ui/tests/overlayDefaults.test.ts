import { describe, expect, it } from "vitest";
import { overlayDefaultsDiff, overlayColor, overlayRadio } from "../src/overlayDefaults";

describe("overlayDefaultsDiff (Overlays menu: Defaults button)", () => {
  const d = { on: { flesh: true, ghost: false, missing: true }, values: { opacity: 100, gone: 5 } };
  it("is empty when every row is at its default", () => {
    expect(overlayDefaultsDiff({ flesh: true, ghost: false }, { opacity: 100 }, d)).toEqual({ on: {}, values: {}, colors: {}, any: false });
  });
  it("lists only the rows that differ, and ignores rows the menu does not have", () => {
    expect(overlayDefaultsDiff({ flesh: false, ghost: false, extra: true }, { opacity: 40 }, d)).toEqual({ on: { flesh: true }, values: { opacity: 100 }, colors: {}, any: true });
  });
  it("works with only toggles or only sliders", () => {
    expect(overlayDefaultsDiff({ a: false }, {}, { on: { a: true } }).any).toBe(true);
    expect(overlayDefaultsDiff({}, { s: 1 }, { values: { s: 1 } }).any).toBe(false);
  });
  it("colour rows: differs when the colour is not the default (null = the row's own look); case and #abc do not count", () => {
    const dc = { colors: { skin: null, line: "#FFFFFF", gone: "#000000" } };
    expect(overlayDefaultsDiff({}, {}, dc, { skin: null, line: "#fff" }).any).toBe(false);
    expect(overlayDefaultsDiff({}, {}, dc, { skin: "#808080", line: "#ffffff" })).toEqual({ on: {}, values: {}, colors: { skin: null }, any: true });
    expect(overlayDefaultsDiff({}, {}, dc, { skin: null, line: "#000000" }).colors).toEqual({ line: "#FFFFFF" });
  });
});

describe("overlayColor", () => {
  it("keeps #rrggbb in lower case, widens #rgb, and refuses anything else", () => {
    expect(overlayColor("#EAB3C4")).toBe("#eab3c4"); expect(overlayColor(" #fa0 ")).toBe("#ffaa00");
    for (const x of ["red", "#12345", "rgb(0,0,0)", "", null, undefined, 5]) expect(overlayColor(x)).toBeNull();
  });
});

import { overlayMenuRoom } from "../src/overlayDefaults";
describe("room for an overlay list", () => {
  it("is what is left between its top and the clipping bottom, less the margin, and never under a few rows", () => {
    expect(overlayMenuRoom(100, 500, 8)).toBe(392); expect(overlayMenuRoom(100.4, 500, 8)).toBe(391); expect(overlayMenuRoom(450, 500, 8)).toBe(96); expect(overlayMenuRoom(450, 500, 8, 40)).toBe(42);
  });
});

import { overlaySubTop } from "../src/overlayDefaults";
describe("where a sub-menu opens", () => {
  it("level with its row; moved up when it would not fit; never above the menu", () => {
    expect(overlaySubTop(200, 100, 50, 600)).toBe(200);
    expect(overlaySubTop(550, 100, 50, 600)).toBe(500);
    expect(overlaySubTop(100, 900, 50, 600)).toBe(50);
  });
});

describe("overlayRadio (one of several rows)", () => {
  it("turns the pressed row on and the others of its set off, and leaves every other row", () => {
    const items = [{ id: "one", radio: "n" }, { id: "two", radio: "n" }, { id: "x", radio: "m" }, { id: "dots" }];
    expect(overlayRadio(items, { one: true, two: false, x: true, dots: true }, "two")).toEqual({ one: false, two: true, x: true, dots: true });
  });
});
