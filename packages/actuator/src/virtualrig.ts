import { CH_PER_UNIT, LIMITS, packFrames, type DmxPackOptions } from "./dmx";
// 実機なしの試験用: 送る側の安全（SendGuard）と、PIC ファームの動きを真似た偽の実機（VirtualRig）。どちらも実機・ネットワークには一切触れない。
// For testing without hardware: sender-side safety (SendGuard) and a fake device that mimics the PIC firmware (VirtualRig). Neither touches hardware or the network.

export interface GuardOptions { /** One wire may stay on at most this long (s) before it is forced off. */ maxOnS?: number; /** After a forced-off the unit stays off this long (s). */ coolS?: number }
/** Sender-side safety (the firmware has none): E-STOP, continuous-on limit with cool-down, and a final all-zero frame. */
export class SendGuard {
  estop = false; readonly forced: number[] = []; private on: number[] = []; private cool: number[] = [];
  constructor(private o: GuardOptions = {}) {}
  setMaxOn(s: number): void { this.o = { ...this.o, maxOnS: s }; }
  /** drive = [e,n,w,s] per unit (0..1). Returns the drive that may be sent. */
  apply(drive: ArrayLike<number>, dt: number): Float32Array {
    const n = Math.floor(drive.length / 4), out = new Float32Array(drive.length), maxOn = this.o.maxOnS ?? LIMITS.maxOnS, coolS = this.o.coolS ?? LIMITS.coolS;
    if (this.on.length !== n) { this.on = new Array(n).fill(0); this.cool = new Array(n).fill(0); this.forced.length = 0; }
    for (let u = 0; u < n; u++) {
      const want = Math.max(drive[u * 4], drive[u * 4 + 1], drive[u * 4 + 2], drive[u * 4 + 3]) > 0.02;
      if (this.estop) { this.on[u] = 0; continue; }
      if (this.cool[u] > 0) { this.cool[u] -= dt; this.on[u] = 0; continue; }
      this.on[u] = want ? this.on[u] + dt : 0;
      if (this.on[u] > maxOn) { this.cool[u] = coolS; this.on[u] = 0; this.forced.push(u); continue; }
      for (let k = 0; k < 4; k++) out[u * 4 + k] = drive[u * 4 + k];
    }
    return out;
  }
}
/** The all-zero frames to send last (and on E-STOP / quit): Select 0, Main 0 for every unit. */
export function finalZeroFrames(units: number, o: DmxPackOptions = {}): Map<number, Uint8Array> { return packFrames(new Float32Array(units * 4), { ...o, armed: true }); }

export interface UnitState { select: number; duty: number; onS: number }
export interface Violation { unit: number; t: number; kind: "duty" | "on-too-long" | "energised-without-signal" }
/** Fake device with the PIC firmware's behaviour: Select 0 = off, 1..4 = that wire, 5+ keeps the previous state, duty = Main/256, and it keeps the last value if DMX stops. */
export class VirtualRig {
  readonly units: UnitState[]; readonly violations: Violation[] = []; t = 0; private lastRx = 0; private seen = new Set<string>();
  constructor(n: number, private o: { firstUniverse?: number; unitsPerUniverse?: number; dutyCap?: number; maxOnS?: number; lossS?: number } = {}) { this.units = Array.from({ length: n }, () => ({ select: 0, duty: 0, onS: 0 })); }
  /** One tick of dt seconds. `frames` null = nothing received (DMX lost). */
  step(dt: number, frames: Map<number, Uint8Array> | null): void {
    const per = this.o.unitsPerUniverse ?? 102, first = this.o.firstUniverse ?? 1;
    if (frames) {
      this.lastRx = this.t;
      this.units.forEach((u, i) => {
        const f = frames.get(first + Math.floor(i / per)); if (!f) return;
        const b = (i % per) * CH_PER_UNIT, sel = f[b + 4];
        if (sel <= 4) u.select = sel; // 5+ keeps the previous state
        u.duty = u.select === 0 ? 0 : f[b + 3] / 256;
      });
    }
    this.t += dt;
    this.units.forEach((u, i) => {
      u.onS = u.select > 0 && u.duty > 0 ? u.onS + dt : 0;
      const flag = (kind: Violation["kind"]) => { const k = kind + i; if (!this.seen.has(k)) { this.seen.add(k); this.violations.push({ unit: i, t: this.t, kind }); } };
      if (u.duty > (this.o.dutyCap ?? LIMITS.mainMax + 0.05)) flag("duty");
      if (u.onS > (this.o.maxOnS ?? LIMITS.maxOnS + 0.5)) flag("on-too-long");
      if (u.duty > 0 && this.t - this.lastRx > (this.o.lossS ?? 1)) flag("energised-without-signal");
    });
  }
  get energised(): number { return this.units.filter((u) => u.select > 0 && u.duty > 0).length; }
}
