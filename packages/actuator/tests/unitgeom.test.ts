import { describe, it, expect } from "vitest";
import { createSwarm, defaultUnitDef, wiresOf } from "../src/unit";
import { jointTip4, jointTipN } from "../src/bend4";
import { unitCenterline, placeInBody, bendAngle } from "../src/unitgeom";
describe("shared unit shape", () => {
  it("jointTipN equals jointTip4 for the default 4 wires", () => {
    expect(jointTipN([1, 0.3, 0.2, 0], [0, 90, 180, 270], 13)).toEqual(jointTip4(1, 0.3, 0.2, 0, 13));
  });
  it("a definition without the new fields behaves as before (4 wires, drive layout i*segments*4+seg*4+wire)", () => {
    expect(wiresOf(defaultUnitDef)).toEqual([0, 90, 180, 270]);
    const s = createSwarm([{ unit: "fever4", x: 0, y: 0 }], [{ ...defaultUnitDef, segments: 2 }]);
    const d = new Float32Array(8); d[4] = 1; // second segment, east
    let r!: ReturnType<typeof s.step>; for (let i = 0; i < 100; i++) r = s.step(d, 1 / 44);
    expect(r.tipX[0]).toBeGreaterThan(3);
  });
  it("a 3-wire unit has segments*3 drive values and bends toward a driven wire", () => {
    const def = { ...defaultUnitDef, wires: [0, 120, 240] };
    const s = createSwarm([{ unit: "fever4", x: 0, y: 0 }, { unit: "fever4", x: 1, y: 0 }], [def]);
    const d = new Float32Array(6); d[3 + 1] = 1; // unit 2, wire at 120 deg
    let r!: ReturnType<typeof s.step>; for (let i = 0; i < 100; i++) r = s.step(d, 1 / 44);
    expect(r.tipX[0]).toBe(0); expect(r.tipX[1]).toBeLessThan(0); expect(r.tipY[1]).toBeGreaterThan(0);
  });
  it("centre line: straight when idle, same length when bent, tip moves toward the driven wire", () => {
    const def = { ...defaultUnitDef, segments: 2, segLenMm: 40 };
    const idle = unitCenterline(def, new Array(8).fill(0)), end = idle[idle.length - 1];
    expect(end[2]).toBeCloseTo(80, 5); expect(end[0]).toBeCloseTo(0, 5);
    const bent = unitCenterline(def, [1, 0, 0, 0, 0, 0, 0, 0]), b = bent[bent.length - 1];
    expect(b[0]).toBeGreaterThan(5); expect(Math.abs(b[1])).toBeLessThan(1e-6);
    // arc length is kept: sum of step lengths of segment 1 about equals 40
    let len = 0; for (let i = 1; i <= 6; i++) len += Math.hypot(bent[i][0] - bent[i - 1][0], bent[i][1] - bent[i - 1][1], bent[i][2] - bent[i - 1][2]);
    expect(len).toBeGreaterThan(39); expect(len).toBeLessThan(40.01);
    expect(bendAngle(13, 110)).toBeGreaterThan(0.1);
  });
  it("placeInBody: yaw 90 turns +x into +y; tilt moves the axis", () => {
    const p = placeInBody({ unit: "u", x: 1, y: 2, z: 3, yawDeg: 90 }, [1, 0, 0]);
    expect(p[0]).toBeCloseTo(1, 6); expect(p[1]).toBeCloseTo(3, 6); expect(p[2]).toBeCloseTo(3, 6);
    const q = placeInBody({ unit: "u", x: 0, y: 0, tiltDeg: 90 }, [0, 0, 1]);
    expect(q[0]).toBeCloseTo(1, 6); expect(q[2]).toBeCloseTo(0, 6);
  });
});
