import { describe, it, expect } from "vitest";
import { handJointAngles, handJointsFlat, HAND_JOINT_LABELS, type Lm3 } from "../src";
const D = Math.PI / 180;
/** A synthetic hand: palm plane z = 0, fingers point +y, thumb side +x, flexion bends towards -z. Metres. `flex` = joint angles (MCP, PIP, DIP) per finger; `abd` = spread (deg) of each proximal bone against its metacarpal. */
function hand(o: { flex?: number[][]; abd?: number[]; thumb?: number[]; aperture?: number } = {}): Lm3[] {
  const lm: Lm3[] = Array.from({ length: 21 }, () => ({ x: 0, y: 0, z: 0 }));
  const bases = [[0.03, 0.09], [0.012, 0.095], [0, 0.098], [-0.012, 0.092], [-0.026, 0.082]].slice(0, 4), len = [0.04, 0.025, 0.02];
  for (let f = 0; f < 4; f++) {
    const [bx, by] = bases[f], m = [5, 9, 13, 17][f], fl = o.flex?.[f] ?? [0, 0, 0], phi = Math.atan2(bx, by) + (o.abd?.[f] ?? 0) * D;
    lm[m] = { x: bx, y: by, z: 0 };
    let x = bx, y = by, z = 0, th = 0;
    for (let k = 0; k < 3; k++) { th += fl[k] * D; x += Math.sin(phi) * Math.cos(th) * len[k]; y += Math.cos(phi) * Math.cos(th) * len[k]; z -= Math.sin(th) * len[k]; lm[m + 1 + k] = { x, y, z }; }
  }
  const ap = (o.aperture ?? 40) * D, t = o.thumb ?? [0, 0], phi = Math.atan2(0.03, 0.09) + ap, lens = [0.045, 0.032, 0.026];
  lm[1] = { x: 0.02, y: 0.02, z: 0 }; let x = 0.02, y = 0.02, z = 0, th = 0;
  for (let k = 0; k < 3; k++) { if (k > 0) th += t[k - 1] * D; x += Math.sin(phi) * Math.cos(th) * lens[k]; y += Math.cos(phi) * Math.cos(th) * lens[k]; z -= Math.sin(th) * lens[k]; lm[2 + k] = { x, y, z }; }
  return lm;
}
const near = (a: number, b: number, tol = 0.3) => expect(Math.abs(a - b)).toBeLessThan(tol);
describe("handJointAngles", () => {
  it("flat hand: every flexion 0, spread 0", () => {
    const j = handJointAngles(hand())!;
    for (const f of [j.index, j.middle, j.ring, j.little]) { near(f.mcp, 0); near(f.pip, 0); near(f.dip, 0); near(f.abd, 0); }
  });
  it("recovers MCP/PIP/DIP of each finger from 0 to 95 degrees", () => {
    const flex = [[60, 80, 40], [10, 20, 5], [85, 95, 60], [30, 45, 70]], j = handJointAngles(hand({ flex }))!;
    [j.index, j.middle, j.ring, j.little].forEach((f, i) => { near(f.mcp, flex[i][0]); near(f.pip, flex[i][1]); near(f.dip, flex[i][2]); });
  });
  it("recovers spread, positive towards the thumb", () => {
    const j = handJointAngles(hand({ abd: [12, -6, 0, -15] }))!;
    near(j.index.abd, 12); near(j.middle.abd, -6); near(j.ring.abd, 0); near(j.little.abd, -15);
  });
  it("recovers the thumb joints and aperture", () => {
    const j = handJointAngles(hand({ thumb: [35, 55], aperture: 50 }))!; near(j.thumb.mcp, 35); near(j.thumb.ip, 55); near(j.thumb.aperture, 50);
  });
  it("does not depend on where the hand is or how big: rotate, move, scale", () => {
    const flex = [[40, 60, 20], [0, 0, 0], [70, 80, 50], [20, 30, 10]], a = handJointAngles(hand({ flex, abd: [8, 0, -4, -10] }))!;
    const c = Math.cos(1.1), s = Math.sin(1.1), lm = hand({ flex, abd: [8, 0, -4, -10] }).map((p) => ({ x: 3 * (c * p.x - s * p.z) + 0.4, y: 3 * p.y - 0.2, z: 3 * (s * p.x + c * p.z) + 1 })), b = handJointAngles(lm)!;
    for (const k of ["index", "middle", "ring", "little"] as const) for (const j of ["mcp", "pip", "dip", "abd"] as const) near(a[k][j], b[k][j], 1e-4);
  });
  it("small noise (1 mm on a 90 mm hand) moves the bend angles by only a few degrees", () => {
    let s = 7; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647 - 0.5; };
    const base = hand({ flex: [[50, 70, 40], [50, 70, 40], [50, 70, 40], [50, 70, 40]] }), ref = handJointAngles(base)!; let worst = 0;
    for (let n = 0; n < 200; n++) { const j = handJointAngles(base.map((p) => ({ x: p.x + rnd() * 0.002, y: p.y + rnd() * 0.002, z: p.z + rnd() * 0.002 })))!; worst = Math.max(worst, Math.abs(j.index.pip - ref.index.pip), Math.abs(j.middle.dip - ref.middle.dip)); }
    expect(worst).toBeLessThan(25); // finite, not wild; the real accuracy is measured with a recorded clip
  });
  it("gives null for no hand, a wrong size, NaN or a collapsed hand", () => {
    expect(handJointAngles(null)).toBeNull(); expect(handJointAngles([])).toBeNull();
    expect(handJointAngles(hand().map((p, i) => (i === 3 ? { ...p, x: NaN } : p)))).toBeNull();
    expect(handJointAngles(hand().map(() => ({ x: 0, y: 0, z: 0 })))).toBeNull();
  });
  it("flat form: 20 values in label order, also from a flat 63-number array", () => {
    const h = hand({ flex: [[10, 20, 30], [0, 0, 0], [0, 0, 0], [0, 0, 0]] }), f = handJointsFlat(h), g = handJointsFlat(Float32Array.from(h.flatMap((p) => [p.x, p.y, p.z])));
    expect(HAND_JOINT_LABELS.length).toBe(20); expect(f.length).toBe(20); near(f[HAND_JOINT_LABELS.indexOf("index.pip")], 20); near(g[5], f[5], 1e-3); expect(handJointsFlat(null).length).toBe(0);
  });
});
