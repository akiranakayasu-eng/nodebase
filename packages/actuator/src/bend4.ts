// 4 方位屈曲タイプ（Tentacles Fever / Parasitic Finger）: SMA 4 本を断面の東(0°)・北(90°)・西(180°)・南(270°)に置く。
// 出典: /mnt/project-files/nagi-app/4方位屈曲の構造メモ.md（12/18）。曲げ量 maxMm は資料に数値が無く**未確認の仮の値**（動画・実機の測定待ち）。
// 4-bearing type: four SMA wires at E/N/W/S. maxMm is an UNCONFIRMED placeholder (no number in the sources yet).
export const wireAngles4Deg = [0, 90, 180, 270] as const;
/** Tip deflection (mm) of one 4-wire segment from wire displacements (E, N, W, S), each 0..1. Opposite wires cancel. */
export function jointTip4(e: number, n: number, w: number, s: number, maxMm = 10): [number, number] {
  return [maxMm * (e - w), maxMm * (n - s)];
}
/** A multi-segment tentacle: the tips of the segments add up (serial chain, small-angle approximation). `segs` is [e,n,w,s] per segment. */
export function chainTip4(segs: ReadonlyArray<readonly [number, number, number, number]>, maxMm = 10): [number, number] {
  let x = 0, y = 0;
  for (const [e, n, w, s] of segs) { const [dx, dy] = jointTip4(e, n, w, s, maxMm); x += dx; y += dy; }
  return [x, y];
}
