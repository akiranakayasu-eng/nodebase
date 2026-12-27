// B: シリコンチューブ × バイオメタル（SMA 線）の曲げの幾何。チューブの断面に線が 90° ずつ（E/N/W/S）に通り、線が縮むと一定曲率で曲がる。
// 入力の縮み率（epsPct）と線の位置（wireOffsetMm）は出典なし（橙）。チューブの剛性・摩擦・熱は含めない（幾何だけ）。
// B: geometry of a silicone tube with 4 SMA wires at E/N/W/S. A contracting wire bends the tube with constant curvature. Strain and wire offset are unsourced inputs (orange); tube stiffness, friction and heat are not modelled.
export interface TubeBendIn { lengthMm: number; wireOffsetMm: number; epsPct: number; drive: [number, number, number, number] }
export interface TubeBendOut {
  /** per-wire contraction, mm (E,N,W,S) */ contractMm: number[];
  /** per-wire strain, % */ strainPct: number[];
  /** centre-line length after the mean shortening, mm */ effLenMm: number;
  curvature: number; angleDeg: number; dirDeg: number;
  /** tip lateral deflection and height from the base, mm */ tipLatMm: number; tipHeightMm: number;
  /** centre line points in the bend plane: [lateral, height] */ line: [number, number][];
}
export function tubeBend(p: TubeBendIn, n = 24): TubeBendOut {
  const L = Math.max(1e-6, p.lengthMm), r = Math.max(1e-6, p.wireOffsetMm), e = p.epsPct / 100;
  const d = p.drive.map((v) => Math.max(0, Math.min(1, v))), strainPct = d.map((v) => v * p.epsPct), contractMm = d.map((v) => v * e * L);
  const kx = (d[0] - d[2]) * e / (2 * r), ky = (d[1] - d[3]) * e / (2 * r), k = Math.hypot(kx, ky);
  // The centre line also shortens by the mean strain of the four wires (all four contracting shortens the tube without bending it).
  const e0 = (d[0] + d[1] + d[2] + d[3]) / 4 * e, Le = L * (1 - e0), theta = k * Le;
  const line: [number, number][] = [];
  for (let i = 0; i <= n; i++) { const s = (Le * i) / n; line.push(k < 1e-9 ? [0, s] : [(1 - Math.cos(k * s)) / k, Math.sin(k * s) / k]); }
  const tip = line[n];
  return { contractMm, strainPct, effLenMm: Le, curvature: k, angleDeg: (theta * 180) / Math.PI, dirDeg: k < 1e-9 ? 0 : ((Math.atan2(ky, kx) * 180) / Math.PI + 360) % 360, tipLatMm: tip[0], tipHeightMm: tip[1], line };
}

/** 3D points of the tube for drawing: rings (cross-section circles of radius dia/2) every part of the length, and the four wires (at offset r, E/N/W/S) along the centre line. World: x = East, y = up (along the tube), z = North, in mm. */
export function tubePoints3D(p: TubeBendIn & { diaMm: number }, rings = 10, seg = 16, n = 24): { rings: number[][][]; wires: number[][][]; centre: number[][] } {
  const o = tubeBend(p, n), k = o.curvature, Le = o.effLenMm, phi = (o.dirDeg * Math.PI) / 180, ux = Math.cos(phi), uz = Math.sin(phi), vx = -uz, vz = ux;
  // frame at arc length s: tangent T (tilts toward u by ks), and the base axes X (East) and Z (North) rotated about the bend-plane normal v.
  const frame = (s: number) => {
    const th = k * s, c = Math.cos(th), sn = Math.sin(th);
    const rot = (a: number[]) => { // Rodrigues about v = (vx, 0, vz), angle th (z-up tilts toward u)
      const d = vx * a[0] + vz * a[2], cx = 0 * a[2] - vz * a[1], cy = vz * a[0] - vx * a[2], cz = vx * a[1] - 0 * a[0];
      return [a[0] * c - cx * sn + vx * d * (1 - c), a[1] * c - cy * sn, a[2] * c - cz * sn + vz * d * (1 - c)]; // rotation by -th about v tilts the up axis toward u (the bend direction)
    };
    return { ex: rot([1, 0, 0]), ez: rot([0, 0, 1]) };
  };
  const centreAt = (s: number): number[] => (k < 1e-9 ? [0, s, 0] : [(ux * (1 - Math.cos(k * s))) / k, Math.sin(k * s) / k, (uz * (1 - Math.cos(k * s))) / k]);
  const at = (s: number, a: number, rad: number): number[] => { const c = centreAt(s), { ex, ez } = frame(s), ca = Math.cos(a) * rad, sa = Math.sin(a) * rad; return [c[0] + ca * ex[0] + sa * ez[0], c[1] + ca * ex[1] + sa * ez[1], c[2] + ca * ex[2] + sa * ez[2]]; };
  const ringList: number[][][] = [];
  for (let i = 0; i <= rings; i++) { const s = (Le * i) / rings, r: number[][] = []; for (let j = 0; j <= seg; j++) r.push(at(s, (2 * Math.PI * j) / seg, p.diaMm / 2)); ringList.push(r); }
  const wires = [0, 90, 180, 270].map((deg) => Array.from({ length: n + 1 }, (_, i) => at((Le * i) / n, (deg * Math.PI) / 180, p.wireOffsetMm)));
  return { rings: ringList, wires, centre: Array.from({ length: n + 1 }, (_, i) => centreAt((Le * i) / n)) };
}

/** B → A: the approximation used by the many-unit simulation (A) is the tip lateral bend of ONE segment with one wire fully driven (E). */
export function approxBendMm(p: { lengthMm: number; wireOffsetMm: number; epsPct: number }): number {
  return tubeBend({ ...p, drive: [1, 0, 0, 0] }).tipLatMm;
}
/** The wire contraction (%) at which B gives the bend `tipMm` (bisection; the bend grows with the contraction). Used to compare B with an A value or a measurement. */
export function epsForBend(p: { lengthMm: number; wireOffsetMm: number }, tipMm: number): number {
  let lo = 0, hi = (2.3 * 2 * p.wireOffsetMm * 100) / p.lengthMm; // the lateral tip bend grows up to about 130° of bend (1/k scale), so search only below that
  for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (approxBendMm({ ...p, epsPct: mid }) < tipMm) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}

type V3 = [number, number, number];
/** Where a segment starts: its base point and its local axes (East, up = tangent, North) in world. */
export interface SegFrame { pos: number[]; ex: number[]; ey: number[]; ez: number[] }
export const applyFrame = (f: SegFrame, v: number[]): number[] => [f.pos[0] + f.ex[0] * v[0] + f.ey[0] * v[1] + f.ez[0] * v[2], f.pos[1] + f.ex[1] * v[0] + f.ey[1] * v[1] + f.ez[1] * v[2], f.pos[2] + f.ex[2] * v[0] + f.ey[2] * v[1] + f.ez[2] * v[2]];
const mat = (a: V3, b: V3, c: V3) => ({ a, b, c }); // columns: local East, up (tangent), North in world
/** Multi-segment chain (A→多関節): segments joined end to end, each with its own four wire drives. A segment starts where the previous one ends, along its end tangent, so bends add up in 3D. Returns the centre line of the whole chain and the end of each segment (mm; x East, y up, z North at the base). */
export function chainBend(p: { lengthMm: number; wireOffsetMm: number; epsPct: number }, drives: [number, number, number, number][], n = 20): { centre: number[][]; ends: number[][]; starts: SegFrame[]; tipHeightMm: number; tipDistMm: number; totalAngleDeg: number } {
  let pos: V3 = [0, 0, 0], R = mat([1, 0, 0], [0, 1, 0], [0, 0, 1]);
  const toWorld = (v: number[]): V3 => [R.a[0] * v[0] + R.b[0] * v[1] + R.c[0] * v[2], R.a[1] * v[0] + R.b[1] * v[1] + R.c[1] * v[2], R.a[2] * v[0] + R.b[2] * v[1] + R.c[2] * v[2]];
  const centre: number[][] = [], ends: number[][] = [], starts: SegFrame[] = []; let totalAngle = 0;
  drives.forEach((drive, si) => {
    starts.push({ pos: [...pos], ex: [...R.a], ey: [...R.b], ez: [...R.c] });
    const o = tubeBend({ ...p, drive }, n), k = o.curvature, Le = o.effLenMm, phi = (o.dirDeg * Math.PI) / 180, ux = Math.cos(phi), uz = Math.sin(phi), th = k * Le, c = Math.cos(th), sn = Math.sin(th);
    const rot = (a: number[]) => { const vx = -uz, vz = ux, d = vx * a[0] + vz * a[2], cx = -vz * a[1], cy = vz * a[0] - vx * a[2], cz = vx * a[1]; return [a[0] * c - cx * sn + vx * d * (1 - c), a[1] * c - cy * sn, a[2] * c - cz * sn + vz * d * (1 - c)]; };
    for (let i = si === 0 ? 0 : 1; i <= n; i++) { const s = (Le * i) / n, loc = k < 1e-9 ? [0, s, 0] : [(ux * (1 - Math.cos(k * s))) / k, Math.sin(k * s) / k, (uz * (1 - Math.cos(k * s))) / k], w = toWorld(loc); centre.push([pos[0] + w[0], pos[1] + w[1], pos[2] + w[2]]); }
    const endLoc = k < 1e-9 ? [0, Le, 0] : [(ux * (1 - Math.cos(th))) / k, Math.sin(th) / k, (uz * (1 - Math.cos(th))) / k], we = toWorld(endLoc);
    const ex = toWorld(rot([1, 0, 0])), ez = toWorld(rot([0, 0, 1])), ey = toWorld(k < 1e-9 ? [0, 1, 0] : [ux * Math.sin(th), Math.cos(th), uz * Math.sin(th)]);
    pos = [pos[0] + we[0], pos[1] + we[1], pos[2] + we[2]]; R = mat(ex, ey, ez); ends.push([...pos]); totalAngle += o.angleDeg;
  });
  const tip = centre[centre.length - 1] ?? [0, 0, 0];
  return { centre, ends, starts, tipHeightMm: tip[1], tipDistMm: Math.hypot(tip[0], tip[2]), totalAngleDeg: totalAngle };
}
