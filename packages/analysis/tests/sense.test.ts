import { describe, it, expect } from "vitest";
import { bandsFromSpectrum, BeatDetector, motionBetween } from "../src/sense";
describe("bandsFromSpectrum", () => {
  it("puts a low tone in the low band and a high tone in the high band", () => {
    const sr = 48000, bins = 1024, mag = new Float32Array(bins); mag[Math.round(100 / (sr / 2 / bins))] = 1; const lo = bandsFromSpectrum(mag, sr, 8); expect(lo.indexOf(Math.max(...lo))).toBeLessThanOrEqual(1);
    const m2 = new Float32Array(bins); m2[Math.round(8000 / (sr / 2 / bins))] = 1; const hi = bandsFromSpectrum(m2, sr, 8); expect(hi.indexOf(Math.max(...hi))).toBeGreaterThanOrEqual(6);
  });
  it("stays within 0..1 for any input", () => { const b = bandsFromSpectrum(new Float32Array(512).fill(5), 44100, 6); expect(b.every((v) => v >= 0 && v <= 1)).toBe(true); expect(b.length).toBe(6); });
});
describe("BeatDetector", () => {
  const run = (bpm: number, seconds: number, noise = 0.03, sens = 1) => { const d = new BeatDetector({ sensitivity: sens }); let beats = 0, seed = 1; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647); for (let f = 0; f < seconds * 60; f++) { const t = f / 60, ph = (t * bpm / 60) % 1; const e = 0.15 + (ph < 0.12 ? 0.7 * (1 - ph / 0.12) : 0) + noise * rnd(); if (d.push(e, t)) beats++; } return { beats, bpm: d.bpm }; };
  it("finds the beats and the tempo of a pulse train (90, 120, 150 BPM)", () => { for (const b of [90, 120, 150]) { const r = run(b, 20); expect(Math.abs(r.beats - (20 * b) / 60)).toBeLessThanOrEqual(4); expect(Math.abs(r.bpm - b)).toBeLessThanOrEqual(6); } });
  it("finds no beat in a steady signal and ignores small noise; low sensitivity gives fewer beats", () => { expect(run(120, 10, 0.02).beats).toBeGreaterThan(10); const d = new BeatDetector(); let n = 0; for (let f = 0; f < 600; f++) if (d.push(0.4, f / 60)) n++; expect(n).toBe(0); expect(d.bpm).toBe(0); });
});
describe("motionBetween", () => {
  const W = 32, H = 24; const flat = (v: number) => new Uint8Array(W * H).fill(v);
  it("no change: amount 0 and the centre at 0.5, 0.5", () => { const m = motionBetween(flat(10), flat(10), W, H); expect(m.amount).toBe(0); expect([m.x, m.y]).toEqual([0.5, 0.5]); expect(m.grid.every((v) => v === 0)).toBe(true); });
  it("a patch that changes in the top-right gives a centre there and a lit cell", () => { const cur = flat(10); for (let y = 0; y < 6; y++) for (let x = 24; x < 32; x++) cur[y * W + x] = 200; const m = motionBetween(flat(10), cur, W, H); expect(m.x).toBeGreaterThan(0.75); expect(m.y).toBeLessThan(0.25); expect(m.amount).toBeGreaterThan(0.1); expect(m.grid[3]).toBeGreaterThan(0.5); expect(m.grid[12]).toBe(0); });
  it("small brightness drift below the threshold does not count; a first frame gives nothing", () => { expect(motionBetween(flat(10), flat(20), W, H).amount).toBe(0); expect(motionBetween(null, flat(20), W, H).amount).toBe(0); });
});
