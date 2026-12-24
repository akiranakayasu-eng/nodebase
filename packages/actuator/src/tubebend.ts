// B: シリコンチューブ × バイオメタル（SMA 線）の曲げの幾何。チューブの断面に線が 90° ずつ（E/N/W/S）に通り、線が縮むと一定曲率で曲がる。
// 入力の縮み率（epsPct）と線の位置（wireOffsetMm）は出典なし（橙）。チューブの剛性・摩擦・熱は含めない（幾何だけ）。
// B: geometry of a silicone tube with 4 SMA wires at E/N/W/S. A contracting wire bends the tube with constant curvature. Strain and wire offset are unsourced inputs (orange); tube stiffness, friction and heat are not modelled.
export interface TubeBendIn { lengthMm: number; wireOffsetMm: number; epsPct: number; drive: [number, number, number, number] }
export interface TubeBendOut {
  /** per-wire contraction, mm (E,N,W,S) */ contractMm: number[];
  /** per-wire strain, % */ strainPct: number[];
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
  return { contractMm, strainPct, curvature: k, angleDeg: (theta * 180) / Math.PI, dirDeg: k < 1e-9 ? 0 : ((Math.atan2(ky, kx) * 180) / Math.PI + 360) % 360, tipLatMm: tip[0], tipHeightMm: tip[1], line };
}
