import { describe, it, expect } from "vitest";
import { mixLayers, defaultIsHtp } from "../src/layers";
describe("mixLayers", () => {
  it("brightness: the highest wins (HTP), whatever the layer order", () => {
    const a = { id: "a", values: { "f1.dim": 0.8 } }, b = { id: "b", values: { "f1.dim": 0.3 } };
    expect(mixLayers([a, b])["f1.dim"]).toBe(0.8); expect(mixLayers([b, a])["f1.dim"]).toBe(0.8);
  });
  it("colour / position: the layer above wins (LTP); a lower layer shows where the upper one is silent", () => {
    const r = mixLayers([{ id: "a", values: { "f1.r": 1, "f1.pan": 0.2 } }, { id: "b", values: { "f1.r": 0 } }]); expect(r["f1.r"]).toBe(0); expect(r["f1.pan"]).toBe(0.2);
  });
  it("opacity scales brightness and blends LTP values from what is below", () => {
    const r = mixLayers([{ id: "a", values: { "f1.dim": 1, "f1.r": 1 } }, { id: "b", values: { "f1.dim": 1, "f1.r": 0 }, opacity: 0.25 }]); expect(r["f1.dim"]).toBe(1); expect(r["f1.r"]).toBeCloseTo(0.75);
    expect(mixLayers([{ id: "b", values: { "f1.dim": 1 }, opacity: 0.5 }])["f1.dim"]).toBe(0.5);
  });
  it("disabled layers and non-finite values are ignored; isHtp can be replaced", () => {
    expect(mixLayers([{ id: "a", values: { "f1.dim": 1 }, enabled: false }, { id: "b", values: { "f1.dim": NaN } }])).toEqual({});
    expect(mixLayers([{ id: "a", values: { x: 1 } }, { id: "b", values: { x: 0.5 } }], (k) => k === "x").x).toBe(1);
    expect(defaultIsHtp("f1.dimmer") && defaultIsHtp("f1.Intensity") && !defaultIsHtp("f1.r")).toBe(true);
  });
});
