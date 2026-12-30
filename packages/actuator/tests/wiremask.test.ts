import { describe, expect, it, afterEach } from "vitest";
import { wireOn, maskDrive, maskRows } from "../src/wiremask";
afterEach(() => { wireOn.fill(true); });
describe("wire ON/OFF", () => {
  it("returns the same drive when every wire is ON", () => { const d = Float32Array.of(1, 1, 1, 1); expect(maskDrive(d)).toBe(d); });
  it("zeroes an OFF wire in every segment and leaves the input alone", () => {
    wireOn[1] = false; const d = Float32Array.of(1, 0.5, 1, 1, 0.2, 0.4, 0.6, 0.8), m = maskDrive(d);
    expect(Array.from(m)).toEqual([1, 0, 1, 1, Math.fround(0.2), 0, Math.fround(0.6), Math.fround(0.8)]); expect(d[1]).toBe(0.5);
  });
  it("masks rows too", () => { wireOn[0] = false; expect(maskRows([[1, 1, 1, 1]])).toEqual([[0, 1, 1, 1]]); });
});
