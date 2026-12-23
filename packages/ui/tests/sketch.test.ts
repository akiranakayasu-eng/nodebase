import { describe, expect, it } from "vitest";
import { sketchPoint, sketchExtend, sketchErase, sketchDraw, type SketchStroke } from "../src/sketch";

describe("sketch (pen strokes over a view)", () => {
  it("points are fractions of the box, kept inside it", () => {
    expect(sketchPoint(50, 25, 200, 100)).toEqual([0.25, 0.25]); expect(sketchPoint(-5, 500, 200, 100)).toEqual([0, 1]); expect(sketchPoint(1, 1, 0, 0)).toEqual([0, 0]);
  });
  it("a stroke skips points that are too close to the last one", () => {
    const s: SketchStroke = { color: "red", width: 4, points: [[0.5, 0.5]] };
    expect(sketchExtend(s, [0.5005, 0.5])).toBe(s); expect(sketchExtend(s, [0.6, 0.5]).points).toEqual([[0.5, 0.5], [0.6, 0.5]]);
  });
  it("the eraser removes whole strokes it touches and leaves the rest (same list when nothing is hit)", () => {
    const a: SketchStroke = { color: "red", width: 4, points: [[0.1, 0.1], [0.2, 0.1]] }, b: SketchStroke = { color: "blue", width: 4, points: [[0.8, 0.8]] }, all = [a, b];
    expect(sketchErase(all, [0.21, 0.1], 0.02)).toEqual([b]); expect(sketchErase(all, [0.5, 0.5], 0.02)).toBe(all);
    expect(sketchErase(all, [0.8, 0.9], 0.06, 0.5)).toEqual([a]);   // a wide box: the same distance in y is half as far
  });
  it("draws lines in box pixels with the width scaled, and a dot for a single point", () => {
    const calls: string[] = []; const g = { strokeStyle: "", fillStyle: "", lineWidth: 0, lineCap: "", lineJoin: "", beginPath: () => calls.push("begin"), moveTo: (x: number, y: number) => calls.push(`m${x},${y}`), lineTo: (x: number, y: number) => calls.push(`l${x},${y}`), stroke: () => calls.push(`stroke${g.lineWidth}`), arc: (x: number, y: number, r: number) => calls.push(`arc${x},${y},${r}`), fill: () => calls.push("fill") };
    sketchDraw(g, [{ color: "red", width: 4, points: [[0, 0], [0.5, 1]] }, { color: "blue", width: 6, points: [[1, 1]] }], 200, 100, 2);
    expect(calls).toEqual(["begin", "m0,0", "l100,100", "stroke8", "begin", "arc200,100,6", "fill"]);
  });
});
