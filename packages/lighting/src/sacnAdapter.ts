// 照明の出力アダプタ: universe ノードの最新の 512 スロットを、エンジンの tick ごとに main 側へ渡す（送信は main の ioHandlers が行う）。
// Lighting output adapter: hands the latest 512 slots of each universe node to the main process on every engine tick (the main-side ioHandler does the sending).
import type { IODef } from "./types";

export const SACN_ADAPTER_ID = "lighting.sacn";
export interface SacnFrame { universe: number; slots: Uint8Array }

/** Latest frame per sACN universe number, written by `lighting.universe` nodes when they evaluate. */
export const universeFrames = new Map<number, Uint8Array>();

export function createSacnAdapter(): IODef {
  return {
    id: SACN_ADAPTER_ID,
    onTick(ctx) {
      for (const [universe, slots] of universeFrames) ctx.send({ universe, slots } satisfies SacnFrame);
    },
  };
}
