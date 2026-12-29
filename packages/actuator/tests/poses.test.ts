import { describe, it, expect } from "vitest";
import { presetPoses, parseClip, clipDrive, clipLengthS, longestOnS, poseByName } from "../src/poses";
const lib = presetPoses, near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
describe("poses and clips (rock-paper-scissors)", () => {
  it("finds a pose by the Japanese or English half of its name", () => {
    expect(poseByName(lib, "グー")?.name).toBe("グー / Fist"); expect(poseByName(lib, "Open")?.name).toBe("パー / Open"); expect(poseByName(lib, "x")).toBeUndefined();
  });
  it("parses pose:move:hold, skips unknown poses and bad numbers", () => {
    const s = parseClip("グー:0.5:1, ???:1:1, チョキ:x:1, パー:1:2", lib);
    expect(s).toEqual([{ pose: "グー / Fist", moveS: 0.5, holdS: 1 }, { pose: "パー / Open", moveS: 1, holdS: 2 }]); expect(clipLengthS(s)).toBe(4.5);
  });
  it("moves linearly to a pose, holds it, and loops back from the last pose", () => {
    const s = parseClip("パー:1:1, グー:2:1", lib), L = clipLengthS(s); expect(L).toBe(5);
    expect(near(clipDrive(0.5, s, lib, 3)[0], 0.5)).toBe(true); // the loop comes from グー (E=1) to パー (E=0): halfway
    expect(clipDrive(1.5, s, lib, 3)[0]).toBe(0); // holding パー
    expect(near(clipDrive(3, s, lib, 3)[0], 0.5)).toBe(true); // halfway to グー
    expect(clipDrive(4.5, s, lib, 3)[0]).toBe(1); expect(near(clipDrive(5.5, s, lib, 3)[0], 0.5)).toBe(true); // the next loop
  });
  it("a one-shot clip starts in its first pose and holds the last", () => {
    const s = parseClip("グー:1:1, パー:1:1", lib); expect(clipDrive(0, s, lib, 3, false)[0]).toBe(1); expect(clipDrive(99, s, lib, 3, false)[0]).toBe(0);
  });
  it("チョキ drives segment 2 on the west wire; fewer segments just drop the rest", () => {
    const d = clipDrive(0, parseClip("チョキ:0:1", lib), lib, 3); expect([d[4], d[5], d[6], d[7]]).toEqual([0, 0, 1, 0]);
    expect(clipDrive(0, parseClip("チョキ:0:1", lib), lib, 1).length).toBe(4);
  });
  it("reports how long one wire stays on in a row", () => {
    const s = parseClip("グー:0.5:2, パー:0.5:1", lib); const w = longestOnS(s, lib, 3); expect(w).toBeGreaterThan(2.4); expect(w).toBeLessThan(3.2);
  });
});
