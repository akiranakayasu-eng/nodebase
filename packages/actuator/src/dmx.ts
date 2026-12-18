import type { IODef } from "../../core/src";
// 4 方位屈曲ユニットの DMX 5ch（R, G, B, Main, Select）への詰め込み。意味は原表（Tentacles Fever plus の DMX 対応表）の列名と、
// 10ch 仮割当の「方向 0..255 = 0..360°・強さ」からの推測で、実機では未確認（PROVISIONAL）。送るかどうかは基盤の出力パネル（既定はドライラン）と armed が決める。
// Packs a 4-bearing unit into 5 DMX channels (R, G, B, Main, Select). The meaning is inferred from the column names of the original table and the 10ch
// layout (direction 0..255 = 0..360°, strength) and is UNCONFIRMED on hardware. Whether anything is sent is decided by the base Output panel (dry-run by default) and `armed`.
const q = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
export const CH_PER_UNIT = 5;

/** Four wires (E, N, W, S; 0..1 each) → strength 0..1 and direction 0..1 of a turn (0 = East, counter-clockwise, N = 0.25). Opposite wires cancel. */
export function wiresToMainSelect(e: number, n: number, w: number, s: number): { main: number; select: number } {
  const vx = e - w, vy = n - s, main = Math.min(1, Math.hypot(vx, vy));
  if (main < 1e-6) return { main: 0, select: 0 };
  const a = Math.atan2(vy, vx);
  return { main, select: (a < 0 ? a + 2 * Math.PI : a) / (2 * Math.PI) };
}

export const packChannels5 = (r: number, g: number, b: number, main: number, select: number): Uint8Array => Uint8Array.of(q(r), q(g), q(b), q(main), q(select));

export interface DmxPackOptions { unitsPerUniverse?: number; firstUniverse?: number; armed?: boolean; led?: number }
/** Every segment is one 5ch unit. `drive` is [e, n, w, s] per segment (0..1). Not armed → all zeros (no current). Returns one 512-slot frame per universe. */
export function packFrames(drive: ArrayLike<number>, o: DmxPackOptions): Map<number, Uint8Array> {
  const per = Math.max(1, Math.min(102, Math.floor(o.unitsPerUniverse ?? 102))), first = o.firstUniverse ?? 1;
  const units = Math.floor(drive.length / 4), out = new Map<number, Uint8Array>();
  for (let u = 0; u < units; u++) {
    const uni = first + Math.floor(u / per), frame = out.get(uni) ?? new Uint8Array(512); out.set(uni, frame);
    if (!o.armed) continue;
    const { main, select } = wiresToMainSelect(drive[u * 4], drive[u * 4 + 1], drive[u * 4 + 2], drive[u * 4 + 3]);
    const base = (u % per) * CH_PER_UNIT, led = q((o.led ?? 0) * 255);
    frame.set(packChannels5(led, led, led, main * 255, select * 255), base);
  }
  return out;
}

/** Latest frame per sACN universe, written by `actuator.dmx` when it evaluates; the adapter hands them to the main process. */
export const actuatorFrames = new Map<number, Uint8Array>();
export const ACTUATOR_SACN_ADAPTER_ID = "actuator.sacn";
export function createActuatorSacnAdapter(): IODef {
  return { id: ACTUATOR_SACN_ADAPTER_ID, onTick(ctx) { for (const [universe, slots] of actuatorFrames) ctx.send({ universe, slots }); } };
}
