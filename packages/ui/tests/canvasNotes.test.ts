// @vitest-environment node
import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MdLite, containedIds, frameZ, colorOf, type Box } from "../src/canvasNotes";

describe("Frame / Note helpers", () => {
  const f: Box = { id: "f", x: 0, y: 0, w: 300, h: 200, frame: true };
  it("a frame carries the boxes whose centre is inside it, not itself, not bigger frames", () => {
    const all: Box[] = [f, { id: "in", x: 10, y: 10, w: 100, h: 50, frame: false }, { id: "out", x: 400, y: 10, w: 100, h: 50, frame: false }, { id: "half", x: 260, y: 10, w: 100, h: 50, frame: false },
      { id: "small", x: 20, y: 80, w: 100, h: 60, frame: true }, { id: "big", x: -50, y: -50, w: 900, h: 700, frame: true }];
    expect(containedIds(f, all).sort()).toEqual(["in", "small"]);
  });
  it("small frames sit in front of big ones, all behind the nodes", () => { expect(frameZ(100, 100)).toBeGreaterThan(frameZ(1000, 1000)); expect(frameZ(10, 10)).toBeLessThan(0); });
  it("colour index wraps and tolerates junk", () => { expect(colorOf(0)).toBe(colorOf(8)); expect(colorOf("x")).toBe(colorOf(0)); expect(colorOf(-1)).toBe(colorOf(7)); });
  it("Markdown-lite: headings, lists, bold, code; HTML stays text", () => {
    const h = renderToStaticMarkup(createElement(MdLite, { text: "# T\n- a\n- **b**\n\n`c` <img src=x>" }));
    expect(h).toContain("<span>T</span>"); expect((h.match(/<li>/g) ?? []).length).toBe(2); expect(h).toContain("<b>b</b>"); expect(h).toContain("<code"); expect(h).not.toContain("<img"); expect(h).toContain("&lt;img");
  });
});
