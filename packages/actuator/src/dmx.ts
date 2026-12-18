import type { IODef } from "../../core/src";
// 4 方位屈曲ユニットの DMX 5ch（R, G, B, Main, Select）。PIC ファーム GA17Apr_w6Based_2026（main.c:42-75, main.h:20,143）を読んで確認した意味:
// Select = どの SMA 線か（0 = 全オフ、1〜4 = A1〜A4 のうち 1 本だけ。5 以上は前の状態を保つ）、Main = その 1 本の PWM デューティ（Main/256）。
// ファーム側に通電上限・強制オフ・無信号検出は無い（DMX が止まると最後の値で通電し続ける）ので、安全は送る側が持つ。実機の hex が同じソースかは未確認。
// 送るかどうかは基盤の出力パネル（既定はドライラン）と armed が決める。
// 5 DMX channels (R, G, B, Main, Select) of a 4-bearing unit. Meaning read from the PIC firmware source (main.c:42-75, main.h:20,143):
// Select = which SMA wire (0 = all off, 1..4 = A1..A4, only one at a time; 5+ keeps the previous state), Main = PWM duty of that one wire (Main/256).
// The firmware has NO current limit, forced-off or loss-of-signal protection (it keeps the last value if DMX stops), so the sender must provide safety. That the burned hex matches this source is unconfirmed.
const q = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
export const CH_PER_UNIT = 5;

/** Four wires (E, N, W, S; 0..1 each) → the firmware takes ONE wire at a time: the strongest one. select = 1..4 (E, N, W, S), main = its 0..1 level; nothing above `floor` → select 0, main 0. */
export function wiresToMainSelect(e: number, n: number, w: number, s: number, floor = 0.02): { main: number; select: number } {
  const v = [e, n, w, s]; let k = 0; for (let i = 1; i < 4; i++) if (v[i] > v[k]) k = i;
  return v[k] > floor ? { main: Math.min(1, v[k]), select: k + 1 } : { main: 0, select: 0 };
}

export const packChannels5 = (r: number, g: number, b: number, main: number, select: number): Uint8Array => Uint8Array.of(q(r), q(g), q(b), q(main), q(select));

export interface DmxPackOptions { unitsPerUniverse?: number; firstUniverse?: number; armed?: boolean; led?: number; /** Cap of Main (0..1). Default 0.2: no wire is driven harder than 20 % until the real limit is measured. */ mainMax?: number }
/** Every segment is one 5ch unit. `drive` is [e, n, w, s] per segment (0..1). Not armed → all zeros (no current). Returns one 512-slot frame per universe. */
export function packFrames(drive: ArrayLike<number>, o: DmxPackOptions): Map<number, Uint8Array> {
  const per = Math.max(1, Math.min(102, Math.floor(o.unitsPerUniverse ?? 102))), first = o.firstUniverse ?? 1;
  const units = Math.floor(drive.length / 4), out = new Map<number, Uint8Array>();
  for (let u = 0; u < units; u++) {
    const uni = first + Math.floor(u / per), frame = out.get(uni) ?? new Uint8Array(512); out.set(uni, frame);
    if (!o.armed) continue;
    const { main, select } = wiresToMainSelect(drive[u * 4], drive[u * 4 + 1], drive[u * 4 + 2], drive[u * 4 + 3]);
    const base = (u % per) * CH_PER_UNIT, led = q((o.led ?? 0) * 255);
    frame.set(packChannels5(led, led, led, Math.min(main, o.mainMax ?? 0.2) * 255, select), base);
  }
  return out;
}

/** Latest frame per sACN universe, written by `actuator.dmx` when it evaluates; the adapter hands them to the main process. */
export const actuatorFrames = new Map<number, Uint8Array>();
export const ACTUATOR_SACN_ADAPTER_ID = "actuator.sacn";
export function createActuatorSacnAdapter(): IODef {
  return { id: ACTUATOR_SACN_ADAPTER_ID, onTick(ctx) { for (const [universe, slots] of actuatorFrames) ctx.send({ universe, slots }); } };
}
