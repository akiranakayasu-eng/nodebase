import { describe, it, expect } from "vitest";
import { runPreflight, standardChecks, type BodyDesc, type PoseFrame } from "../src/index";

const body: BodyDesc = {
  joints: [{ id: "knee", min: -10, max: 10, maxSpeed: 100 }],
  parts: [
    { id: "foot", shape: { kind: "sphere", r: 2 }, foot: true },
    { id: "head", shape: { kind: "sphere", r: 5 }, tiltLimitDeg: 20 },
    { id: "leg", shape: { kind: "capsule", r: 1, h: 10 } },
  ],
  ignorePairs: [["foot", "leg"]],
};
const frame = (t: number, o: Partial<{ knee: number; footY: number; legX: number; q: [number, number, number, number] }> = {}): PoseFrame => ({
  t, jointValues: { knee: o.knee ?? 0 },
  partPoses: { foot: { pos: [0, o.footY ?? 2, 0] }, head: { pos: [0, 30, 0], rot: o.q }, leg: { pos: [o.legX ?? 50, 18, 0] } },
});

describe("preflight", () => {
  it("passes a clean motion", () => {
    const r = runPreflight({ body, motion: (t) => frame(t, { knee: Math.sin(t) }), duration: 1, checks: standardChecks });
    expect(r.pass).toBe(true); expect(r.findings).toEqual([]);
  });
  it("fails a joint limit and a too-fast joint", () => {
    expect(runPreflight({ body, motion: (t) => frame(t, { knee: 11 }), duration: 0.2 }).findings[0].checkId).toBe("joint-limit");
    const fast = runPreflight({ body, motion: (t) => frame(t, { knee: t < 0.1 ? 0 : 9 }), duration: 0.3, dt: 0.05 });
    expect(fast.findings.some((f) => f.message.includes("too fast"))).toBe(true);
  });
  it("finds a collision (head vs leg) and respects ignorePairs", () => {
    const r = runPreflight({ body, motion: (t) => frame(t, { legX: 3 }), duration: 0.1 });
    expect(r.pass).toBe(false); expect(r.findings.some((f) => f.where === "head~leg")).toBe(true);
    expect(r.findings.some((f) => f.where === "foot~leg")).toBe(false);
  });
  it("finds ground penetration and only warns on a floating body", () => {
    expect(runPreflight({ body, motion: (t) => frame(t, { footY: -3 }), duration: 0.1 }).findings.some((f) => f.checkId === "ground" && f.severity === "fail")).toBe(true);
    const air = runPreflight({ body, motion: (t) => frame(t, { footY: 20 }), duration: 0.1 });
    expect(air.pass).toBe(true); expect(air.findings[0].severity).toBe("warn");
  });
  it("finds tilt over the limit", () => {
    const s = Math.sin((30 * Math.PI) / 360), c = Math.cos((30 * Math.PI) / 360); // 30 deg about Z
    const r = runPreflight({ body, motion: (t) => frame(t, { q: [0, 0, s, c] }), duration: 0.1 });
    expect(r.findings.find((f) => f.checkId === "tilt")?.value).toBeCloseTo(30, 3);
  });
  it("is deterministic and sorted by time", () => {
    const m = (t: number) => frame(t, { knee: t < 0.2 ? 0 : 11, footY: t > 0.1 ? -3 : 2 });
    const a = runPreflight({ body, motion: m, duration: 0.4 }), b = runPreflight({ body, motion: m, duration: 0.4 });
    expect(a).toEqual(b); expect(a.findings.map((f) => f.t)).toEqual([...a.findings.map((f) => f.t)].sort((x, y) => x - y));
  });
});
