import { describe, expect, it } from "vitest";
import { headingFor } from "../src/menuAim";

const right = { left: 200, right: 400, top: 40, bottom: 240 }, left = { left: -200, right: 0, top: 40, bottom: 240 };
describe("headingFor (a slanted move to an open sub-menu)", () => {
  it("holds for every slant that ends on the sub-menu, on either side", () => {
    for (let y = 40; y <= 240; y += 20) for (let x = 20; x <= 180; x += 20) {
      const a = { x, y: 50 }, k = 0.2;
      expect(headingFor(a, { x: a.x + (200 - a.x) * k, y: a.y + (y - a.y) * k }, right)).toBe(true);
      expect(headingFor(a, { x: a.x - a.x * k, y: a.y + (y - a.y) * k }, left)).toBe(true);
    }
  });
  it("is false for standing still, straight up or down, away from it, and a slant that misses it", () => {
    const a = { x: 100, y: 50 };
    for (const b of [{ x: 100, y: 50 }, { x: 100, y: 80 }, { x: 100, y: 20 }, { x: 90, y: 55 }, { x: 105, y: 90 }]) expect(headingFor(a, b, right)).toBe(false);
    expect(headingFor(a, { x: 110, y: 55 }, left)).toBe(false);
  });
});
