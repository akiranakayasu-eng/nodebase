import { describe, it, expect } from "vitest";
import { presetPoses, parseClip, clipDrive, clipLengthS, longestOnS, poseByName } from "../src/poses";
const lib = presetPoses, near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
describe("poses and clips (named poses)", () => {
  it("finds a pose by the Japanese or English half of its name", () => {
    expect(poseByName(lib, "E に曲げる")?.name).toBe("E に曲げる / Bend E"); expect(poseByName(lib, "Straight")?.name).toBe("直立 / Straight"); expect(poseByName(lib, "x")).toBeUndefined();
  });
  it("parses pose:move:hold, skips unknown poses and bad numbers", () => {
    const s = parseClip("E に曲げる:0.5:1, ???:1:1, S 字:x:1, 直立:1:2", lib);
    expect(s).toEqual([{ pose: "E に曲げる / Bend E", moveS: 0.5, holdS: 1 }, { pose: "直立 / Straight", moveS: 1, holdS: 2 }]); expect(clipLengthS(s)).toBe(4.5);
  });
  it("moves linearly to a pose, holds it, and loops back from the last pose", () => {
    const s = parseClip("直立:1:1, E に曲げる:2:1", lib), L = clipLengthS(s); expect(L).toBe(5);
    expect(near(clipDrive(0.5, s, lib, 3)[0], 0.5)).toBe(true); // the loop comes from E に曲げる (E=1) to 直立 (E=0): halfway
    expect(clipDrive(1.5, s, lib, 3)[0]).toBe(0); // holding 直立
    expect(near(clipDrive(3, s, lib, 3)[0], 0.5)).toBe(true); // halfway to E に曲げる
    expect(clipDrive(4.5, s, lib, 3)[0]).toBe(1); expect(near(clipDrive(5.5, s, lib, 3)[0], 0.5)).toBe(true); // the next loop
  });
  it("a one-shot clip starts in its first pose and holds the last", () => {
    const s = parseClip("E に曲げる:1:1, 直立:1:1", lib); expect(clipDrive(0, s, lib, 3, false)[0]).toBe(1); expect(clipDrive(99, s, lib, 3, false)[0]).toBe(0);
  });
  it("S 字 drives segment 2 on the west wire; fewer segments just drop the rest", () => {
    const d = clipDrive(0, parseClip("S 字:0:1", lib), lib, 3); expect([d[4], d[5], d[6], d[7]]).toEqual([0, 0, 1, 0]);
    expect(clipDrive(0, parseClip("S 字:0:1", lib), lib, 1).length).toBe(4);
  });
  it("reports how long one wire stays on in a row", () => {
    const s = parseClip("E に曲げる:0.5:2, 直立:0.5:1", lib); const w = longestOnS(s, lib, 3); expect(w).toBeGreaterThan(2.4); expect(w).toBeLessThan(3.2);
  });
});
