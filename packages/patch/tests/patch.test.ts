import { describe, it, expect } from "vitest";
import { Patch, footprint } from "../src/index";
import type { GdtfMode } from "../../gdtf/src/types";

const fn = (attribute: string, def = 0) => ({ name: attribute, attribute, dmxFrom: 0, dmxTo: 255, default: def });
const mode: GdtfMode = {
  name: "Std",
  geometry: "Body",
  channels: [
    { offsets: [1, 2], bits: 16, geometry: "Body", attribute: "Pan", functions: [fn("Pan", 32768)] },
    { offsets: [3], bits: 8, geometry: "Body", attribute: "Dimmer", functions: [fn("Dimmer")] },
    { offsets: [4], bits: 8, geometry: "Body", attribute: "ColorAdd_R", functions: [fn("ColorAdd_R", 10)] },
  ],
};

describe("Patch", () => {
  it("computes footprint", () => expect(footprint(mode)).toBe(4));

  it("writes defaults on add (16-bit big-endian)", () => {
    const p = new Patch();
    p.addFixture({ id: "a", mode, universe: 1, address: 11 });
    const s = p.slots(1);
    expect([s[10], s[11], s[12], s[13]]).toEqual([0x80, 0x00, 0, 10]);
  });

  it("sets 8-bit and 16-bit attributes from 0..1", () => {
    const p = new Patch();
    p.addFixture({ id: "a", mode, universe: 2, address: 1 });
    expect(p.set("a", "Dimmer", 1)).toBe(true);
    expect(p.set("a", "Pan", 1)).toBe(true);
    expect(p.set("a", "Dimmer", 0.5)).toBe(true);
    const s = p.slots(2);
    expect([s[0], s[1], s[2]]).toEqual([255, 255, 128]);
    expect(p.set("a", "Zoom", 1)).toBe(false);
    expect(p.set("nope", "Dimmer", 1)).toBe(false);
  });

  it("clamps out-of-range values", () => {
    const p = new Patch();
    p.addFixture({ id: "a", mode, universe: 1, address: 1 });
    p.set("a", "Dimmer", 5);
    expect(p.slots(1)[2]).toBe(255);
    p.set("a", "Dimmer", -1);
    expect(p.slots(1)[2]).toBe(0);
  });

  it("rejects overlaps, overflow and duplicates; allows other universes", () => {
    const p = new Patch();
    p.addFixture({ id: "a", mode, universe: 1, address: 1 });
    expect(() => p.addFixture({ id: "b", mode, universe: 1, address: 4 })).toThrow(/overlaps/);
    expect(() => p.addFixture({ id: "c", mode, universe: 1, address: 510 })).toThrow(RangeError);
    expect(() => p.addFixture({ id: "a", mode, universe: 1, address: 100 })).toThrow(/duplicate/);
    p.addFixture({ id: "d", mode, universe: 2, address: 1 });
    expect(p.activeUniverses()).toEqual([1, 2]);
  });

  it("clears slots when a fixture is removed", () => {
    const p = new Patch();
    p.addFixture({ id: "a", mode, universe: 1, address: 1 });
    p.set("a", "Dimmer", 1);
    p.removeFixture("a");
    expect([...p.slots(1).slice(0, 4)]).toEqual([0, 0, 0, 0]);
    expect(p.activeUniverses()).toEqual([]);
  });
});
