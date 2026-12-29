import { describe, it, expect } from "vitest";
import { UnitDesignController, designFields, provColor } from "../src/unitdesign";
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
  it("targets the unit node; the unit definition, the segment count included, also reaches the other nodes and the drive makers", () => {
    const sent: { node: string; key: string }[] = [];
    const api = { getGraph: () => ({ nodes: [{ id: "swarm", type: "actuator.swarm", params: {} }, { id: "unit", type: "actuator.swarm", params: { segments: 3 } }, { id: "w", type: "actuator.wave4", params: {} }, { id: "m", type: "actuator.motion", params: {} }, { id: "t", type: "actuator.track", params: {} }], edges: [] }), getOutput: () => undefined, send: (m: never) => { sent.push(m); }, on: () => () => {} } as never;
    const c = new UnitDesignController(api);
    expect(c.nodeId()).toBe("unit"); expect(c.values().segments).toBe(3);
    c.set("segLenMm", 50); expect(sent.map((m) => m.node)).toEqual(["unit", "swarm"]);
    sent.length = 0; c.set("segments", 2); expect(sent.map((m) => m.node)).toEqual(["unit", "swarm", "w", "m"]);
  });
  it("preview follows the values", () => {
    const { api } = fakeApi({ segments: 2, segLenMm: 40, wireCount: 3 });
    const p = new UnitDesignController(api).preview(0);
    expect(p.def.wires).toEqual([0, 120, 240]); expect(p.line[p.line.length - 1][2]).toBeCloseTo(80, 4);
  });
  it("every field names its source; values without a source are orange", () => {
    for (const f of designFields) expect(f.source.length).toBeGreaterThan(5);
    expect(provColor(designFields.find((f) => f.key === "tauMech")!.prov)).toBe("#c26a00");
    expect(provColor(designFields.find((f) => f.key === "diaMm")!.prov)).toBe("inherit");
  });
  it("motion fields reach the preview def and the other nodes", () => {
    const { api, sent } = fakeApi({ tauOn: 0.8, tauOff: 1.2 });
    const c = new UnitDesignController(api); expect(c.preview().def.tauOn).toBe(0.8); expect(c.values().tauMech).toBe(0.25);
    c.set("tauOff", 1.5); expect(sent[0]).toEqual({ type: "setParam", node: "swarm", key: "tauOff", value: 1.5 });
  });
});
