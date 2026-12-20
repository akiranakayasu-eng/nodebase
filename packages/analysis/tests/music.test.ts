import { describe, it, expect } from "vitest";
import { Dynamics, analyzeMusic, musicFrameAt, LiveMusic, splitBands, NO_MUSIC } from "../src/music";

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

describe("accents, bar, envelopes, sections", () => {
  // accent on every 4th beat (loud), others soft; a quiet intro, a loud peak, a silent gap
  const bpm = 120, n = SR * 40, x = new Float32Array(n), per = SR * 0.5;
  for (let b = 0; b * per < n; b++) { const s0 = Math.round(b * per), t = b * 0.5; if (t > 22 && t < 25) continue; const amp = t < 10 ? 0.12 : t < 20 ? 0.3 : 0.7, acc = b % 4 === 0 ? 1.6 : 1; for (let i = 0; i < 2000 && s0 + i < n; i++) x[s0 + i] += Math.min(0.95, amp * acc) * Math.sin((2 * Math.PI * 60 * i) / SR) * Math.exp(-i / 500); }
  const a = analyzeMusic(x, SR), at = (t: number) => musicFrameAt(a, t);
  it("finds the head of the bar and a stronger accent there", () => { let hd = 0, other = 0, nh = 0, no = 0; for (let t = 12; t < 20; t += 0.5) { const f = at(t + 0.02); if (f.beatInBar === 0) { hd += f.beatStrength; nh++; } else { other += f.beatStrength; no++; } } expect(nh).toBeGreaterThan(2); expect(hd / nh).toBeGreaterThan(other / no); const dbs = []; for (let t = 5; t < 35; t += 0.01) if (at(t).downbeat) dbs.push(t); expect(dbs.length).toBeGreaterThan(5); });
  it("barPhase runs 0..1 over four beats", () => { const v = []; for (let t = 12; t < 14; t += 0.1) v.push(at(t).barPhase); expect(Math.max(...v)).toBeGreaterThan(0.6); expect(Math.min(...v)).toBeLessThan(0.4); });
  it("envelopes follow quickly and the smooth level slowly; the silent gap is found", () => { expect(at(15.02).bassEnv).toBeGreaterThan(0.2); const g = at(24); expect(g.silent).toBe(1); expect(g.rest).toBe(1); expect(at(15.3).silent).toBe(0); expect(Math.abs(at(30.0).smooth - at(30.4).smooth)).toBeLessThan(0.15); });
  it("quiet intro, peak later; a drop is flagged when the peak starts", () => { expect(at(4).section).toBeLessThan(2); expect(Math.max(...Array.from({ length: 40 }, (_, i) => at(28 + i * 0.2).section))).toBe(2); let drops = 0; for (let t = 0; t < 40; t += 0.02) drops += at(t).drop > 0 ? 1 : 0; expect(drops).toBeGreaterThan(0); });
  it("Dynamics: peak needs the intensity to pass 0.7 and a build-up shows while rising", () => { const d = new Dynamics(); let o = d.step(0.05, { level: 0.1, bass: 0, mid: 0, high: 0, intensity: 0.1, onset: false }); for (let i = 0; i < 100; i++) o = d.step(0.05, { level: 0.1, bass: 0, mid: 0, high: 0, intensity: 0.1, onset: false }); expect(o.section).toBe(0); let bu = 0; for (let i = 0; i < 20; i++) { o = d.step(0.05, { level: 0.5, bass: 0, mid: 0, high: 0, intensity: 0.1 + i * 0.025, onset: i % 4 === 0 }); bu = Math.max(bu, o.buildup); } expect(bu).toBeGreaterThan(0.05); });
});
describe("LiveMusic dynamics", () => {
  it("flags silence after quiet, keeps values in range, and has bar position after 4+ beats", () => {
    const l = new LiveMusic(), m = new Float32Array(512); let r = NO_MUSIC; const SRl = 22050;
    for (let f = 0; f < 600; f++) { const t = f / 60, hit = f % 30 === 0; m.fill(0); m[3] = hit ? 1 : 0.1; r = l.push(m, SRl, hit ? 0.8 : 0.2, t); for (const v of [r.beatStrength, r.barPhase, r.bassEnv, r.midEnv, r.highEnv, r.smooth, r.buildup]) expect(v >= 0 && v <= 1).toBe(true); expect(r.beatInBar >= 0 && r.beatInBar <= 3).toBe(true); }
    for (let f = 600; f < 700; f++) r = l.push(new Float32Array(512), SRl, 0, f / 60);
    expect(r.silent).toBe(1); expect(r.rest).toBe(1);
  });
});
