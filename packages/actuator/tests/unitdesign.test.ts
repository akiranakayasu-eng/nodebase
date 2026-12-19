import { describe, it, expect } from "vitest";
import { UnitDesignController } from "../src/unitdesign";
const fakeApi = (params: Record<string, unknown>) => {
  const sent: unknown[] = [];
  return { sent, api: { getGraph: () => ({ nodes: [{ id: "swarm", type: "actuator.swarm", params }], edges: [] }), getOutput: () => undefined, send: (m: unknown) => { sent.push(m); }, on: () => () => {} } as never };
};
describe("unit design controller", () => {
  it("reads defaults and clamps edits", () => {
    const { api, sent } = fakeApi({ segments: 2, maxMm: 13 });
    const c = new UnitDesignController(api);
    expect(c.values().segments).toBe(2); expect(c.values().wireCount).toBe(4); expect(c.values().segLenMm).toBe(110);
    expect(c.set("segments", 9)).toBe(true); expect(sent[0]).toEqual({ type: "setParam", node: "swarm", key: "segments", value: 3 });
    expect(c.set("nope", 1)).toBe(false);
  });
  it("preview follows the values", () => {
    const { api } = fakeApi({ segments: 2, segLenMm: 40, wireCount: 3 });
    const p = new UnitDesignController(api).preview(0);
    expect(p.def.wires).toEqual([0, 120, 240]); expect(p.line[p.line.length - 1][2]).toBeCloseTo(80, 4);
  });
});
