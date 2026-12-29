import { describe, expect, it } from "vitest";
import { driveSource, wiresOf, SUPPLY_V } from "../src/drivegraph";
const api = (edges: Array<{ from: [string, string]; to: [string, string] }>, ids: string[]) => ({ getGraph: () => ({ nodes: ids.map((id) => ({ id })), edges }) as never });
describe("drive graph", () => {
  it("follows the drive edge into the single unit first, then the swarm", () => {
    expect(driveSource(api([{ from: ["m", "drive"], to: ["unit", "drive"] }, { from: ["w", "out"], to: ["swarm", "drive"] }], ["unit", "swarm", "m", "w"]))).toEqual({ swarm: "unit", from: ["m", "drive"] });
    expect(driveSource(api([{ from: ["w", "out"], to: ["swarm", "drive"] }], ["swarm", "w"]))).toEqual({ swarm: "swarm", from: ["w", "out"] });
    expect(driveSource(api([], ["swarm"]))).toBeNull();
  });
  it("reads the four wires of a segment, repeated or per unit", () => {
    expect(wiresOf([1, 0, 0, 0, 0, 0, 0.5, 0], 8, 3, 1)).toEqual([0, 0, 0.5, 0]);
    expect(wiresOf([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16], 8, 1, 0)).toEqual([9, 10, 11, 12]);
  });
  it("the supply voltage is marked as unsourced", () => { expect(SUPPLY_V.sourced).toBe(false); });
});
