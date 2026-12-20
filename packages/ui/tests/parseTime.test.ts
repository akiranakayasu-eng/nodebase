import { describe, expect, it } from "vitest";
import { parseTime } from "../src/timelineGeometry";
describe("parseTime", () => {
  it("reads seconds, minutes, timecode and frames", () => {
    expect(parseTime("18.35", 30)).toBeCloseTo(18.35); expect(parseTime("18.35s", 30)).toBeCloseTo(18.35);
    expect(parseTime("0:18.35", 30)).toBeCloseTo(18.35); expect(parseTime("1:05.5", 30)).toBeCloseTo(65.5);
    expect(parseTime("0:18:15", 30)).toBeCloseTo(18.5); expect(parseTime("550f", 30)).toBeCloseTo(550 / 30);
    expect(parseTime("", 30)).toBeNull(); expect(parseTime("abc", 30)).toBeNull(); expect(parseTime("-3", 30)).toBeNull();
  });
});
