import type { IODef } from "../../core/src";
// 4 方位屈曲ユニットの DMX 5ch（R, G, B, Main, Select）。PIC ファーム GA17Apr_w6Based_2026（main.c:42-75, main.h:20,143）を読んで確認した意味:
// Select = どの SMA 線か（0 = 全オフ、1〜4 = A1〜A4 のうち 1 本だけ。5 以上は前の状態を保つ）、Main = その 1 本の PWM デューティ（Main/256）。
// ファーム側に通電上限・強制オフ・無信号検出は無い（DMX が止まると最後の値で通電し続ける）ので、安全は送る側が持つ。実機の hex が同じソースかは未確認。
// 送るかどうかは基盤の出力パネル（既定はドライラン）と armed が決める。
// 5 DMX channels (R, G, B, Main, Select) of a 4-bearing unit. Meaning read from the PIC firmware source (main.c:42-75, main.h:20,143):
// Select = which SMA wire (0 = all off, 1..4 = A1..A4, only one at a time; 5+ keeps the previous state), Main = PWM duty of that one wire (Main/256).
// The firmware has NO current limit, forced-off or loss-of-signal protection (it keeps the last value if DMX stops), so the sender must provide safety. That the burned hex matches this source is unconfirmed.
/** The ONE place for the sender-side limits (the firmware has none). SendGuard, the fake device, the simulation ("real" mode) and the actuator.dmx node all read these. */
export const LIMITS = { /** Main (PWM duty) cap, 0..1 */ mainMax: 0.2, /** a wire may stay on at most this long (s) */ maxOnS: 6, /** then it stays off this long (s) */ coolS: 6 } as const;
const q = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
export const CH_PER_UNIT = 5;

/** Four wires (E, N, W, S; 0..1 each) → the firmware takes ONE wire at a time: the strongest one. select = 1..4 (E, N, W, S), main = its 0..1 level; nothing above `floor` → select 0, main 0. */
export function wiresToMainSelect(e: number, n: number, w: number, s: number, floor = 0.02): { main: number; select: number } {
  const v = [e, n, w, s]; let k = 0; for (let i = 1; i < 4; i++) if (v[i] > v[k]) k = i;
  return v[k] > floor ? { main: Math.min(1, v[k]), select: k + 1 } : { main: 0, select: 0 };
}

export const packChannels5 = (r: number, g: number, b: number, main: number, select: number): Uint8Array => Uint8Array.of(q(r), q(g), q(b), q(main), q(select));

export interface DmxPackOptions { unitsPerUniverse?: number; firstUniverse?: number; armed?: boolean; led?: number; /** Cap of Main (0..1). Default 0.2: no wire is driven harder than 20 % until the real limit is measured. */ mainMax?: number }
/** What the device can really do with `drive` ([e,n,w,s] per segment, 0..1): only the strongest wire is on, at most `mainMax`. Used to show the simulation as the real device would move. */
export function realizeDrive(drive: ArrayLike<number>, mainMax: number = LIMITS.mainMax): Float32Array {
  const out = new Float32Array(drive.length - (drive.length % 4));
  for (let u = 0; u * 4 + 3 < drive.length; u++) { const { main, select } = wiresToMainSelect(drive[u * 4], drive[u * 4 + 1], drive[u * 4 + 2], drive[u * 4 + 3]); if (select) out[u * 4 + select - 1] = Math.min(main, mainMax, 1); }
  return out;
}
/** Every segment is one 5ch unit. `drive` is [e, n, w, s] per segment (0..1). Not armed → all zeros (no current). Returns one 512-slot frame per universe. */
export function packFrames(drive: ArrayLike<number>, o: DmxPackOptions): Map<number, Uint8Array> {
  const per = Math.max(1, Math.min(102, Math.floor(o.unitsPerUniverse ?? 102))), first = o.firstUniverse ?? 1;
  const units = Math.floor(drive.length / 4), out = new Map<number, Uint8Array>();
  for (let u = 0; u < units; u++) {
    const uni = first + Math.floor(u / per), frame = out.get(uni) ?? new Uint8Array(512); out.set(uni, frame);
    if (!o.armed) continue;
    const { main, select } = wiresToMainSelect(drive[u * 4], drive[u * 4 + 1], drive[u * 4 + 2], drive[u * 4 + 3]);
    const base = (u % per) * CH_PER_UNIT, led = q((o.led ?? 0) * 255);
    frame.set(packChannels5(led, led, led, Math.min(main, o.mainMax ?? LIMITS.mainMax) * 255, select), base);
  }
  return out;
}

/** Latest frame per sACN universe, written by `actuator.dmx` when it evaluates; the adapter hands them to the main process. */
export const actuatorFrames = new Map<number, Uint8Array>();
// Frames are kept per actuator.dmx node (keyed by its state object) and merged into actuatorFrames, so a second node does not erase the first one's frames.
const perNode = new Map<object, Map<number, Uint8Array>>();
export function publishFrames(owner: object, frames: Map<number, Uint8Array>): void {
  perNode.set(owner, frames); actuatorFrames.clear();
  for (const m of perNode.values()) for (const [u, f] of m) actuatorFrames.set(u, f);
}
let zeroTicks = 0;
/** The firmware keeps the last value when DMX stops, so on E-STOP / stop / quit the next `n` ticks send all-zero frames (Select 0, Main 0). */
export const requestZeroFrames = (n = 5): void => { zeroTicks = n; };
export const ACTUATOR_SACN_ADAPTER_ID = "actuator.sacn";
export function createActuatorSacnAdapter(): IODef {
  return { id: ACTUATOR_SACN_ADAPTER_ID, onTick(ctx) { const z = zeroTicks > 0; if (z) zeroTicks--; for (const [universe, slots] of actuatorFrames) ctx.send({ universe, slots: z ? new Uint8Array(512) : slots }); },
    // Stop all / mode change / output OFF / close / quit: the firmware keeps its last value, so send all-zero frames now and for the next few ticks.
    onStop(ctx) { for (const universe of actuatorFrames.keys()) ctx.send({ universe, slots: new Uint8Array(512) }); requestZeroFrames(); } };
}

/** Session-only arm switch: never saved, false at every start. Output is allowed only when this is on AND the node's armed param is 1 (a saved armed=1 cannot arm a freshly loaded project). */
export const sessionArm = { on: false };
/** Session-only Go (never saved, false at every start): the show is running from its head. Output needs ARM **and** Go: ARM alone sends nothing. `onGo` is set by the app (it starts / stops its show clock); this package does not know the app. */
export const sessionGo: { on: boolean; onGo: ((on: boolean) => void) | null } = { on: false, onGo: null };
