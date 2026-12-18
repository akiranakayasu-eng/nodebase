// Shared shape of one unit (a tentacle, a finger): the centre line from the root to the tip, from the definition and the wire displacements.
// Used by every app that places units on something (a surface, a palm). Circular-arc segments in series, root frame given by yaw/tilt.
// 1 本のユニットの中心線（根元→先端）。定義と各線の縮みから作る。面にも手のひらにも使える共通部分。
import { wiresOf, type UnitDef, type UnitInstance } from "./unit";
import { jointTipN } from "./bend4";

export type Vec3 = [number, number, number];
export const defaultSegLenMm = 110, defaultDiaMm = 5;
/** Bend angle (rad) of one segment from its tip deflection: arc of length L with chord offset d. */
export const bendAngle = (tipMm: number, lenMm: number): number => 2 * Math.asin(Math.min(1, Math.abs(tipMm) / (2 * Math.max(lenMm, 1e-6))));

/** Centre line points (segments*steps + 1) in the unit's own frame: z along the axis, bend toward the resultant wire direction. `x` holds wire displacements per segment: segments*wires numbers. */
export function unitCenterline(def: UnitDef, x: ArrayLike<number>, steps = 6): Vec3[] {
  const wa = wiresOf(def), nw = wa.length, L = def.segLenMm ?? defaultSegLenMm;
  let p: Vec3 = [0, 0, 0];
  // frame: columns are the local axes in unit coordinates
  let R: number[][] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const out: Vec3[] = [p];
  for (let s = 0; s < def.segments; s++) {
    const seg = Array.from({ length: nw }, (_, k) => x[s * nw + k] ?? 0);
    const [dx, dy] = jointTipN(seg, wa, def.maxMm), d = Math.hypot(dx, dy), th = bendAngle(d, L), dir = Math.atan2(dy, dx);
    for (let k = 1; k <= steps; k++) {
      const t = (th * k) / steps, r = th > 1e-6 ? L / th : Infinity;
      // local arc: offset in bend plane (u) and along axis (w)
      const u = Number.isFinite(r) ? r * (1 - Math.cos(t)) : 0, w = Number.isFinite(r) ? r * Math.sin(t) : (L * k) / steps;
      const lx = u * Math.cos(dir), ly = u * Math.sin(dir), lz = w;
      out.push([p[0] + R[0][0] * lx + R[0][1] * ly + R[0][2] * lz, p[1] + R[1][0] * lx + R[1][1] * ly + R[1][2] * lz, p[2] + R[2][0] * lx + R[2][1] * ly + R[2][2] * lz]);
    }
    // advance the frame: rotate by th about the axis perpendicular to the bend direction
    const e = out[out.length - 1]; p = e;
    const ax: Vec3 = [-Math.sin(dir), Math.cos(dir), 0], c = Math.cos(th), sn = Math.sin(th);
    const K = [[0, -ax[2], ax[1]], [ax[2], 0, -ax[0]], [-ax[1], ax[0], 0]];
    const Rr = [0, 1, 2].map((i) => [0, 1, 2].map((j) => (i === j ? c : 0) + (1 - c) * ax[i] * ax[j] + sn * K[i][j]));
    R = [0, 1, 2].map((i) => [0, 1, 2].map((j) => R[i][0] * Rr[0][j] + R[i][1] * Rr[1][j] + R[i][2] * Rr[2][j]));
    p = e;
  }
  return out;
}

/** Place a unit-frame point on the body: yaw about z after tilt about y (degrees), then the instance offset. */
export function placeInBody(inst: UnitInstance, q: Vec3): Vec3 {
  const t = ((inst.tiltDeg ?? 0) * Math.PI) / 180, y = ((inst.yawDeg ?? 0) * Math.PI) / 180;
  const x1 = q[0] * Math.cos(t) + q[2] * Math.sin(t), z1 = -q[0] * Math.sin(t) + q[2] * Math.cos(t);
  return [x1 * Math.cos(y) - q[1] * Math.sin(y) + inst.x, x1 * Math.sin(y) + q[1] * Math.cos(y) + inst.y, z1 + (inst.z ?? 0)];
}
