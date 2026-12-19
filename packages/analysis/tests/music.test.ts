import { describe, it, expect } from "vitest";
import { analyzeMusic, musicFrameAt, LiveMusic, splitBands, NO_MUSIC } from "../src/music";

const SR = 22050;
/** kick-like clicks (60 Hz burst) every beat + a quiet hat; louder second half */
function song(bpm: number, seconds: number): Float32Array {
  const n = SR * seconds, x = new Float32Array(n), per = (60 / bpm) * SR;
  for (let b = 0; b * per < n; b++) { const s0 = Math.round(b * per), amp = s0 > n / 2 ? 0.9 : 0.35; for (let i = 0; i < 2000 && s0 + i < n; i++) x[s0 + i] += amp * Math.sin((2 * Math.PI * 60 * i) / SR) * Math.exp(-i / 500); }
  return x;
}
describe("analyzeMusic", () => {
  const a = analyzeMusic(song(120, 24), SR);
  it("finds the tempo and beats of a click track", () => { expect(Math.abs(a.bpm - 120)).toBeLessThan(3); expect(a.beats.length).toBeGreaterThan(40); });
  it("finds onsets near the clicks", () => { expect(a.onsetTimes.length).toBeGreaterThan(30); const d = a.onsetTimes.map((t) => Math.abs(((t / 0.5) % 1) - Math.round((t / 0.5) % 1))); expect(d.filter((v) => v < 0.15).length / d.length).toBeGreaterThan(0.8); });
  it("puts a 60 Hz kick in the bass, not in the high band", () => { const m = musicFrameAt(a, 18.02); const h = musicFrameAt(a, 18.3); expect(Math.max(m.bass, h.bass)).toBeGreaterThan(0.3); expect(m.high).toBeLessThan(0.2); });
  it("build-up is higher in the loud second half", () => { expect(musicFrameAt(a, 20).intensity).toBeGreaterThan(musicFrameAt(a, 4).intensity + 0.3); });
  it("pulses onset/beat briefly and is all zero outside the song", () => { let on = 0, bt = 0, n = 0; for (let t = 1; t < 20; t += 0.01) { const f = musicFrameAt(a, t); on += f.onset; bt += f.beat; n++; } expect(on / n).toBeLessThan(0.4); expect(bt / n).toBeGreaterThan(0.1); expect(bt / n).toBeLessThan(0.4); expect(musicFrameAt(a, 100)).toEqual(NO_MUSIC); });
  it("all values stay within 0..1", () => { for (let t = 0; t < 24; t += 0.2) { const f = musicFrameAt(a, t); for (const v of [f.level, f.bass, f.low, f.mid, f.high, f.intensity, f.phase, f.onsetStrength, ...f.bands]) expect(v >= 0 && v <= 1).toBe(true); } });
  it("a silent or very short signal gives no beat and no crash", () => { const s = analyzeMusic(new Float32Array(SR), SR); expect(s.bpm).toBe(0); expect(musicFrameAt(s, 0.5).level).toBe(0); expect(() => analyzeMusic(new Float32Array(10), SR)).not.toThrow(); });
});
describe("LiveMusic", () => {
  const bins = 512, spec = (amp: number, bin: number) => { const m = new Float32Array(bins); m[bin] = amp; return m; };
  it("fires onsets on sudden hits, not on a steady tone, and low tone shows in bass", () => {
    const l = new LiveMusic(); let hits = 0, t = 0; for (let f = 0; f < 300; f++) { t = f / 60; const hit = f % 30 === 0; const r = l.push(spec(hit ? 1 : 0.1, 3), SR, hit ? 0.8 : 0.1, t); if (r.onset && f % 30 === 0) hits++; }
    expect(hits).toBeGreaterThan(6); const r = l.push(spec(0.5, 3), SR, 0.3, t + 0.5); expect(r.bass).toBeGreaterThan(0);
    const s = new LiveMusic(); let n = 0; for (let f = 0; f < 300; f++) if (s.push(spec(0.4, 20), SR, 0.3, f / 60).onset && f > 30) n++; expect(n).toBe(0);
  });
  it("intensity follows the loudness and splitBands covers 8 bands", () => { const l = new LiveMusic(); let r = NO_MUSIC; for (let f = 0; f < 600; f++) r = l.push(spec(0.3, 10), SR, f < 300 ? 0.2 : 0.8, f / 60); expect(r.intensity).toBeGreaterThan(0.7); expect(splitBands([0, 0, 1, 1, 1, 0, 0, 0]).mid).toBe(1); });
});
