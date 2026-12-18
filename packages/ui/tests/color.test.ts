import { describe, it, expect } from "vitest";
import { parseHex, toHex, rgbToHsv, hsvToRgb, addToPalette, removeFromPalette, parsePalette } from "../src/color";
describe("color helpers", () => {
  it("parses and prints hex", () => { expect(parseHex("#4248 52")).toBeNull(); expect(parseHex("424852")).toEqual([66, 72, 82]); expect(parseHex("#fa0")).toEqual([255, 170, 0]); expect(parseHex("zzz")).toBeNull(); expect(toHex([66, 72, 82])).toBe("#424852"); expect(toHex([300, -5, 7.4])).toBe("#ff0007"); });
  it("RGB <-> HSV round trips for many colours", () => { for (let r = 0; r < 256; r += 51) for (let g = 0; g < 256; g += 51) for (let b = 0; b < 256; b += 51) { const back = hsvToRgb(rgbToHsv([r, g, b])); expect(Math.abs(back[0] - r) + Math.abs(back[1] - g) + Math.abs(back[2] - b)).toBeLessThanOrEqual(2); } });
  it("known HSV values", () => { expect(rgbToHsv([255, 0, 0])).toEqual([0, 1, 1]); expect(rgbToHsv([0, 255, 0])[0]).toBe(120); expect(rgbToHsv([0, 0, 255])[0]).toBe(240); expect(rgbToHsv([0, 0, 0])).toEqual([0, 0, 0]); expect(hsvToRgb([360, 1, 1])).toEqual([255, 0, 0]); });
  it("palette: max 12, no duplicates, remove, tolerant read", () => {
    let p: string[] = []; for (let i = 0; i < 14; i++) p = addToPalette(p, toHex([i * 10, 0, 0])); expect(p.length).toBe(12); expect(p[11]).toBe("#820000"); expect(addToPalette(p, "#820000")).toEqual(p);
    expect(removeFromPalette(p, "#820000").length).toBe(11); expect(parsePalette(["#ABC", "nope", 5, "#102030"])).toEqual(["#aabbcc", "#102030"]); expect(parsePalette("x")).toEqual([]);
  });
});
