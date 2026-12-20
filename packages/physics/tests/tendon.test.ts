import { describe, it, expect } from "vitest";
import { createTendonWorld, type TendonWorldDesc } from "../src/index";

// A weight hung on one string over a pulley directly above it.
const hang: TendonWorldDesc = { points: [{ id: "m", pos: [0, 1, 0], mass: 0.1 }], bones: [], tendons: [{ id: "s", pulley: [0, 2, 0], point: "m", length: 1 }] };
const run = (w: ReturnType<typeof createTendonWorld>, secs: number, lengths?: Record<string, number>) => { for (let i = 0; i < secs * 120; i++) w.step(1 / 120, lengths); };

describe("tendon world", () => {
  it("holds a weight at the string length and carries its weight as tension", () => {
    const w = createTendonWorld(hang); run(w, 2); expect(w.get("m")[1]).toBeCloseTo(1, 2); expect(w.tension("s")).toBeCloseTo(0.1 * 9.81, 1);
  });
  it("lets the weight fall when the string goes slack (a string never pushes), and pulls it back up when reeled in", () => {
    const w = createTendonWorld(hang, { groundY: 0 }); run(w, 1, { s: 1.5 }); expect(w.get("m")[1]).toBeLessThan(0.6); // free length 1.5 → hangs 1.5 below the pulley (clamped by the floor)
    run(w, 2, { s: 0.5 }); expect(w.get("m")[1]).toBeCloseTo(1.5, 1); expect(w.tension("s")).toBeGreaterThan(0.5);
  });
  it("a slack string is 0 tension and does not push a point that is closer than its length", () => {
    const w = createTendonWorld({ points: [{ id: "m", pos: [0, 1.9, 0], mass: 0.1 }], bones: [], tendons: [{ id: "s", pulley: [0, 2, 0], point: "m", length: 1 }] }, { gravity: [0, 0, 0] });
    run(w, 0.5); expect(w.get("m")[1]).toBeCloseTo(1.9, 6); expect(w.tension("s")).toBe(0);
  });
  it("bones keep their length (a two-point puppet hangs from two strings)", () => {
    const d: TendonWorldDesc = { points: [{ id: "a", pos: [-0.1, 1, 0], mass: 0.05 }, { id: "b", pos: [0.1, 1, 0], mass: 0.05 }], bones: [{ a: "a", b: "b" }],
      tendons: [{ id: "ta", pulley: [-0.1, 2, 0], point: "a", length: 1 }, { id: "tb", pulley: [0.1, 2, 0], point: "b", length: 1 }] };
    const w = createTendonWorld(d); run(w, 1, { ta: 1, tb: 0.8 }); // reel the right side in: the bar tilts, its length stays
    const a = w.get("a"), b = w.get("b"); expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])).toBeCloseTo(0.2, 2); expect(b[1]).toBeGreaterThan(a[1] + 0.1);
  });
  it("is deterministic and reset() returns to the start", () => {
    const a = createTendonWorld(hang), b = createTendonWorld(hang); run(a, 1, { s: 0.7 }); run(b, 1, { s: 0.7 }); expect(a.get("m")).toEqual(b.get("m"));
    a.reset(); expect(a.get("m")).toEqual([0, 1, 0]); expect(a.lengths().s).toBe(1);
  });
  it("rejects an unknown point, a duplicate id, and a massless free point", () => {
    expect(() => createTendonWorld({ points: [], bones: [], tendons: [{ id: "s", pulley: [0, 0, 0], point: "x", length: 1 }] })).toThrow(/unknown point/);
    expect(() => createTendonWorld({ points: [{ id: "a", pos: [0, 0, 0], mass: 1 }, { id: "a", pos: [0, 0, 0], mass: 1 }], bones: [], tendons: [] })).toThrow(/duplicate/);
    expect(() => createTendonWorld({ points: [{ id: "a", pos: [0, 0, 0], mass: 0 }], bones: [], tendons: [] })).toThrow(/mass/);
  });
});
