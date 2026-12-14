import type { GdtfMode } from "../../gdtf/src/types";

/** Fixture node type name -> its GDTF mode. Filled by makeFixtureNodeType; the stage panel reads it to decode slots. */
export const fixtureModes = new Map<string, GdtfMode>();

/** Decode a fixture's slot block back into normalized 0..1 attribute values (inverse of Patch.set). */
export function decodeSlots(mode: GdtfMode, slots: ArrayLike<number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const c of mode.channels) {
    if (c.offsets.length === 0) continue;
    let raw = 0;
    for (const o of c.offsets) raw = raw * 256 + (slots[o - 1] ?? 0);
    const v = raw / (2 ** c.bits - 1);
    if (c.attribute) out[c.attribute] = v;
    for (const f of c.functions) if (f.attribute && out[f.attribute] === undefined) out[f.attribute] = v;
  }
  return out;
}
