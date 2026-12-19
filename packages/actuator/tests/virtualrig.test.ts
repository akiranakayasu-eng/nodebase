import { describe, it, expect } from "vitest";
import { packFrames } from "../src/dmx";
import { SendGuard, VirtualRig, finalZeroFrames } from "../src/virtualrig";
// A 30 s show on a fake rig: no hardware involved. / 実機なしの 30 秒ショー。
const wave = (t: number, n: number) => { const d = new Float32Array(n * 4); for (let u = 0; u < n; u++) d[u * 4] = Math.max(0, Math.sin(t * 2 + u)); return d; };
const run = (opts: { guard?: SendGuard; seconds: number; drive?: (t: number) => Float32Array; lossFrom?: number; zeroAtEnd?: boolean }) => {
  const n = 8, dt = 1 / 44, rig = new VirtualRig(n), guard = opts.guard ?? new SendGuard();
  for (let t = 0; t < opts.seconds; t += dt) {
    const d = guard.apply((opts.drive ?? ((x) => wave(x, n)))(t), dt);
    rig.step(dt, opts.lossFrom !== undefined && t >= opts.lossFrom ? null : packFrames(d, { armed: true }));
  }
  if (opts.zeroAtEnd) rig.step(dt, finalZeroFrames(n));
  return rig;
};
describe("virtual rig (no hardware)", () => {
  it("a normal wave never breaks the duty cap or the on-time limit", () => { const r = run({ seconds: 30, zeroAtEnd: true }); expect(r.violations).toEqual([]); expect(r.energised).toBe(0); });
  it("without the guard a constant drive is flagged as on-too-long; the guard cuts it", () => {
    const hold = () => Float32Array.from([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const bad = run({ seconds: 20, drive: hold, guard: { apply: (d: ArrayLike<number>) => Float32Array.from(d) } as unknown as SendGuard });
    expect(bad.violations.some((v) => v.kind === "on-too-long")).toBe(true);
    const g = new SendGuard(); const ok = run({ seconds: 20, drive: hold, guard: g }); expect(ok.violations).toEqual([]); expect(g.forced.includes(0)).toBe(true);
  });
  it("E-STOP drives everything to zero at once", () => { const g = new SendGuard(); g.estop = true; const r = run({ seconds: 2, guard: g }); expect(r.energised).toBe(0); });
  it("DMX loss is NOT safe on this firmware: the last value stays energised (this is why the sender must send a final zero)", () => {
    const hold = () => Float32Array.from({ length: 32 }, (_, i) => (i === 0 ? 1 : 0));
    const r = run({ seconds: 4, drive: hold, lossFrom: 1 }); expect(r.energised).toBe(1); expect(r.violations.some((v) => v.kind === "energised-without-signal")).toBe(true);
  });
  it("Select 5 and above keeps the previous state", () => {
    const r = new VirtualRig(1), f = new Uint8Array(512); f.set([0, 0, 0, 50, 2]); r.step(0.1, new Map([[1, f]]));
    f.set([0, 0, 0, 80, 9]); r.step(0.1, new Map([[1, f]])); expect(r.units[0].select).toBe(2); expect(r.units[0].duty).toBe(80 / 256);
  });
});
