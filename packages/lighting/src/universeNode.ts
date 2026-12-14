import type { NodeTypeDef } from "./types";
import { universeFrames } from "./sacnAdapter";

const MAX_COUNT = 32;

function countOf(params: Record<string, unknown>): number {
  const n = Math.floor(Number(params.count ?? 1));
  return Math.min(MAX_COUNT, Math.max(1, Number.isFinite(n) ? n : 1));
}

/** Merge fixture slot blocks into one 512-slot universe at the given addresses. */
export const universeNodeType: NodeTypeDef = {
  type: "lighting.universe",
  params: [
    { name: "universe", default: 1, min: 1, max: 63999 }, // sACN の宇宙番号 / sACN universe number
    { name: "count", default: 1, min: 1, max: MAX_COUNT },
    { name: "addresses", default: [1] },
  ],
  inputs: (p) => Array.from({ length: countOf(p) }, (_, i) => ({ name: `f${i + 1}`, type: "slots" as const })),
  outputs: () => [{ name: "slots", type: "slots" as const }],
  evaluate(ctx) {
    const out = new Uint8Array(512);
    const errors: string[] = [];
    const n = countOf(ctx.params);
    const addresses = Array.isArray(ctx.params.addresses) ? (ctx.params.addresses as unknown[]) : [];
    for (let i = 0; i < n; i++) {
      const block = ctx.inputs[`f${i + 1}`];
      if (!(block instanceof Uint8Array)) continue;
      const addr = Number(addresses[i]);
      if (!Number.isInteger(addr) || addr < 1 || addr + block.length - 1 > 512) {
        errors.push(`f${i + 1}: address ${String(addresses[i])} is out of range (block length ${block.length})`);
        continue; // 範囲外は書かない / out of range: not written
      }
      out.set(block, addr - 1);
    }
    ctx.state.errors = errors;
    ctx.outputs.slots = out;
    const uni = Math.floor(Number(ctx.params.universe ?? 1));
    if (Number.isInteger(uni) && uni >= 1 && uni <= 63999) universeFrames.set(uni, out);
  },
};
