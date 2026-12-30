import { describe, expect, it } from "vitest";
import { lfoWave, lfoDrive, pickPattern, LFO_WAVES } from "../src/lfo";
describe("lfo", () => {
  it("every wave stays within -1..1 over a cycle", () => { for (const w of LFO_WAVES) for (const b of [0, 0.5, 1]) for (let i = 0; i <= 200; i++) { const v = lfoWave(w, i / 200, b); expect(v).toBeGreaterThanOrEqual(-1 - 1e-9); expect(v).toBeLessThanOrEqual(1 + 1e-9); } });
  it("sine, ramp and square have the expected shape", () => { expect(lfoWave("sine", 0.25)).toBeCloseTo(1); expect(lfoWave("ramp", 0)).toBe(-1); expect(lfoWave("square", 0.2, 0.5)).toBe(1); expect(lfoWave("square", 0.7, 0.5)).toBe(-1); });
  it("triangle peaks at bias", () => { expect(lfoWave("triangle", 0.3, 0.3)).toBeCloseTo(1); expect(lfoWave("triangle", 0, 0.3)).toBeCloseTo(-1); });
  it("drive is 0..1 and per-wire phase shifts E against W", () => {
    const P = { wave: 0, freq: 1, amp: 0.5, offset: 0.5, bias: 0.5, phase: 0, wirePhase: [0, 0, 0.5, 0] as [number, number, number, number], segments: 2, play: 1 };
    const d = lfoDrive(0.25, P); expect(d.length).toBe(8); for (const v of d) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); }
    expect(d[0] + d[2]).toBeCloseTo(1); // E and W in antiphase around offset 0.5
  });
  it("play = 0 stands still", () => { const P = { wave: 0, freq: 1, amp: 0.5, offset: 0.5, bias: 0.5, phase: 0, wirePhase: [0, 0.25, 0.5, 0.75] as [number, number, number, number], segments: 1, play: 0 }; expect(Array.from(lfoDrive(3.3, P))).toEqual(Array.from(lfoDrive(0, P))); });
  it("pickPattern picks a slot and cross-fades between neighbours", () => {
    const a = Float32Array.of(1, 0), b = Float32Array.of(0, 1), c = Float32Array.of(0.5), d = Float32Array.of(0);
    expect(Array.from(pickPattern([a, b, c, d], 0))).toEqual([1, 0]); expect(Array.from(pickPattern([a, b, c, d], 1))).toEqual([0, 1]);
    expect(Array.from(pickPattern([a, b, c, d], 0.25))).toEqual([0.75, 0.25]); expect(Array.from(pickPattern([a, b, c, d], 2))).toEqual([0.5, 0]); // padded
    expect(Array.from(pickPattern([a, b, c, d], 9))).toEqual([0, 0]); // clamped to the last slot
  });
  it("a wire with gain 0 stays off", () => {
    const P = { wave: 0, freq: 1, amp: 0.5, offset: 0.5, bias: 0.5, phase: 0, wirePhase: [0, 0, 0.5, 0] as [number, number, number, number], wireGain: [1, 0, 1, 0] as [number, number, number, number], segments: 1, play: 1 };
    for (const t of [0, 0.1, 0.3, 0.7]) { const d = lfoDrive(t, P); expect(d[1]).toBe(0); expect(d[3]).toBe(0); }
  });
});
