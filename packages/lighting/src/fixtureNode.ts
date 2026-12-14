import type { GdtfMode } from "../../gdtf/src/types";
import { attributeNames } from "../../gdtf/src/index";
import { Patch, footprint } from "../../patch/src/index";
import type { NodeTypeDef } from "./types";

/** A scalar from a nodebase bundle (Float32Array, length 1 = scalar) or a plain number; undefined if unconnected. */
function scalar(v: unknown): number | undefined {
  if (typeof v === "number") return v;
  if (v instanceof Float32Array && v.length > 0) return v[0];
  return undefined;
}

/** One GDTF fixture mode = one node. Inputs: one 0..1 bundle (scalar = length 1) per attribute. Output: its DMX slots. */
export function makeFixtureNodeType(typeName: string, mode: GdtfMode): NodeTypeDef {
  const attrs = attributeNames(mode);
  const len = footprint(mode);
  return {
    type: typeName,
    params: [],
    inputs: () => attrs.map((a) => ({ name: a, type: "bundle" as const })),
    outputs: () => [{ name: "slots", type: "slots" as const }],
    evaluate(ctx) {
      const patch = new Patch();
      patch.addFixture({ id: "f", mode, universe: 1, address: 1 });
      for (const a of attrs) {
        const v = scalar(ctx.inputs[a]);
        if (v !== undefined) patch.set("f", a, v); // 未接続は GDTF の既定値のまま
      }
      ctx.outputs.slots = patch.slots(1).slice(0, len);
    },
  };
}
