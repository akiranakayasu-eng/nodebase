import { describe, it, expect } from "vitest";
import { surfacePoints } from "../src/surfaces";
describe("surfaces", () => {
  it("plane and wave give count points with unit normals pointing up", () => {
    for (const k of ["plane", "wave"] as const) {
      const p = surfacePoints(k, 3000, 60); expect(p.x.length).toBe(3000);
      for (const i of [0, 1500, 2999]) { expect(Math.abs(Math.hypot(p.nx[i], p.ny[i], p.nz[i]) - 1)).toBeLessThan(0.01); expect(p.ny[i]).toBeGreaterThan(0.7); }
    }
  });
  it("bunny: up to 4000 points inside the unit-height body, normals point away from the centre", () => {
    const p = surfacePoints("bunny", 3000); expect(p.x.length).toBe(3000); expect(surfacePoints("bunny", 9999).x.length).toBe(4000);
    let out = 0, ymin = 9, ymax = -9;
    for (let i = 0; i < 3000; i++) { ymin = Math.min(ymin, p.y[i]); ymax = Math.max(ymax, p.y[i]); expect(Math.abs(Math.hypot(p.nx[i], p.ny[i], p.nz[i]) - 1)).toBeLessThan(0.03); if (p.nx[i] * p.x[i] + p.nz[i] * p.z[i] + p.ny[i] * (p.y[i] - 0.4) > 0) out++; }
    expect(ymin).toBeGreaterThan(-0.01); expect(ymax).toBeLessThan(1.01); expect(out / 3000).toBeGreaterThan(0.8);
  });
});
