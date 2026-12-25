import { describe, it, expect } from "vitest";
import { makeFixtureNodeType, universeNodeType, createLightingPlugin, registerFixtureMode } from "../src/index";
import type { EvalCtx } from "../src/index";
import { Registry } from "../../core/src";
import type { GdtfMode } from "../../gdtf/src/types";

const fn = (attribute: string, def = 0) => ({ name: attribute, attribute, dmxFrom: 0, dmxTo: 255, default: def });
const ch = (attribute: string, offsets: number[], bits: 8 | 16, def = 0) => ({
  offsets, bits, geometry: "Body", attribute, functions: [fn(attribute, def)],
});
const mode: GdtfMode = {
  name: "Std", geometry: "Body",
  channels: [ch("Dimmer", [1], 8), ch("Pan", [2, 3], 16, 32768), ch("ColorAdd_R", [4], 8, 10), ch("ColorAdd_G", [5], 8), ch("ColorAdd_B", [6], 8)],
};

function ctx(inputs: Record<string, unknown>, params: Record<string, unknown> = {}): EvalCtx {
  return { inputs, outputs: {}, state: {}, params, time: 0, dt: 1 / 44, rng: () => 0.5 };
}

describe("fixture node", () => {
  const t = makeFixtureNodeType("lighting.fixture.test", mode);
  it("has one number input per attribute and a slots output", () => {
    expect(t.inputs({}).map((p) => p.name)).toEqual(["Dimmer", "Pan", "ColorAdd_R", "ColorAdd_G", "ColorAdd_B"]);
    expect(t.outputs({})).toEqual([{ name: "slots", type: "slots" }]);
    expect(t.inputs({}).every((p) => p.type === "bundle")).toBe(true);
  });
  it("turns input values into slots", () => {
    const c = ctx({ Dimmer: Float32Array.of(0.5), Pan: Float32Array.of(1), ColorAdd_G: 1 });
    t.evaluate(c);
    expect([...(c.outputs.slots as Uint8Array)]).toEqual([128, 255, 255, 10, 255, 0]);
  });
  it("keeps GDTF defaults for unconnected attributes", () => {
    const c = ctx({});
    t.evaluate(c);
    expect([...(c.outputs.slots as Uint8Array)]).toEqual([0, 0x80, 0x00, 10, 0, 0]);
  });
});

describe("universe node", () => {
  it("writes two fixtures at the given addresses", () => {
    const c = ctx({ f1: new Uint8Array([1, 2, 3]), f2: new Uint8Array([9, 9]) }, { count: 2, addresses: [1, 100] });
    universeNodeType.evaluate(c);
    const u = c.outputs.slots as Uint8Array;
    expect(u.length).toBe(512);
    expect([u[0], u[1], u[2], u[99], u[100]]).toEqual([1, 2, 3, 9, 9]);
    expect(c.state.errors).toEqual([]);
  });
  it("does not write out-of-range blocks and records an error", () => {
    const c = ctx({ f1: new Uint8Array([5, 5, 5]) }, { count: 1, addresses: [511] });
    universeNodeType.evaluate(c);
    expect([...(c.outputs.slots as Uint8Array)].every((b) => b === 0)).toBe(true);
    expect((c.state.errors as string[]).length).toBe(1);
  });
  it("exposes f1..fN inputs from count", () => {
    expect(universeNodeType.inputs({ count: 3 }).map((p) => p.name)).toEqual(["f1", "f2", "f3"]);
  });
});

describe("plugin", () => {
  it("registers lighting.universe and fixture modes", () => {
    const host = new Registry();
    const p = createLightingPlugin();
    expect(p.id).toBe("lighting");
    host.use(p);
    registerFixtureMode(host, "lighting.fixture.test", mode);
    expect([...host.nodeTypes.keys()]).toEqual(["lighting.universe", "lighting.rig", "lighting.fixture.test"]);
  });
});
