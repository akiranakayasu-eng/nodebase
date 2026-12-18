import { describe, it, expect } from "vitest";
import { jointTip4, chainTip4 } from "../src/bend4";
describe("4-bearing joint", () => {
  it("each wire bends toward its own direction", () => {
    expect(jointTip4(1, 0, 0, 0, 10)).toEqual([10, 0]); expect(jointTip4(0, 1, 0, 0, 10)).toEqual([0, 10]);
    expect(jointTip4(0, 0, 1, 0, 10)).toEqual([-10, 0]); expect(jointTip4(0, 0, 0, 1, 10)).toEqual([0, -10]);
  });
  it("opposite wires cancel; two adjacent give a diagonal", () => {
    expect(jointTip4(1, 0, 1, 0, 10)).toEqual([0, 0]);
    const d = jointTip4(1, 1, 0, 0, 10); expect(d).toEqual([10, 10]);
  });
  it("segments add up", () => { expect(chainTip4([[1, 0, 0, 0], [1, 0, 0, 0], [0, 0, 0, 1]], 10)).toEqual([20, -10]); });
});
