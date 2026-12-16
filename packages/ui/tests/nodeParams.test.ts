import { describe, expect, it } from "vitest";
import { pinnedParams, PINS_KEY } from "../src/nodeParams";

const def = (params: object[]) => ({ type: "t", params, inputs: () => [], outputs: () => [], evaluate() {} }) as never;
describe("parameters shown inside a node", () => {
  it("defaults to the first two numbers / switches", () => { expect(pinnedParams(def([{ name: "label", default: "x" }, { name: "a", default: 1 }, { name: "b", default: true }, { name: "c", default: 3 }]), {}).map((p) => p.name)).toEqual(["a", "b"]); });
  it("uses the ones marked primary", () => { expect(pinnedParams(def([{ name: "a", default: 1 }, { name: "b", default: 2, primary: true }]), {}).map((p) => p.name)).toEqual(["b"]); });
  it("the node's own list wins, and can be empty", () => {
    const d = def([{ name: "a", default: 1 }, { name: "b", default: 2 }, { name: "s", default: "x" }]);
    expect(pinnedParams(d, { [PINS_KEY]: ["b", "s"] }).map((p) => p.name)).toEqual(["b"]);
    expect(pinnedParams(d, { [PINS_KEY]: [] })).toEqual([]);
  });
  it("shows nothing for an unknown node type", () => { expect(pinnedParams(undefined, {})).toEqual([]); });
});
