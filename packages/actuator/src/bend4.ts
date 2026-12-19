// 4 方位屈曲タイプ（Tentacles Fever / Parasitic Finger）: SMA 4 本を断面の東(0°)・北(90°)・西(180°)・南(270°)に置く。
// 出典: /mnt/project-files/nagi-app/4方位屈曲の構造メモ.md（12/18）。曲げ量 maxMm は動画 1 本からの概算（約 11〜20mm、中央 13、±30〜50%）で未確認（実機の測定待ち）。
// 4-bearing type: four SMA wires at E/N/W/S. maxMm is an UNCONFIRMED rough estimate: about 11-20 mm (median ~13) from one Tentacles Fever video, uncertainty +-30-50%.
export const wireAngles4Deg = [0, 90, 180, 270] as const;
/** Tip deflection (mm) of one 4-wire segment from wire displacements (E, N, W, S), each 0..1. Opposite wires cancel. */
export function jointTip4(e: number, n: number, w: number, s: number, maxMm = 13): [number, number] {
  return [maxMm * (e - w), maxMm * (n - s)];
}
/** A multi-segment tentacle: the tips of the segments add up (serial chain, small-angle approximation). `segs` is [e,n,w,s] per segment. */
export function chainTip4(segs: ReadonlyArray<readonly [number, number, number, number]>, maxMm = 13): [number, number] {
  let x = 0, y = 0;
  for (const [e, n, w, s] of segs) { const [dx, dy] = jointTip4(e, n, w, s, maxMm); x += dx; y += dy; }
  return [x, y];
}

/** Tip deflection (mm) of one segment with any number of wires at the given angles (degrees); wire displacements 0..1. For [0,90,180,270] this equals jointTip4. */
export function jointTipN(x: ReadonlyArray<number>, anglesDeg: ReadonlyArray<number>, maxMm = 13): [number, number] {
  let dx = 0, dy = 0;
  for (let k = 0; k < anglesDeg.length; k++) { const a = (anglesDeg[k] * Math.PI) / 180; dx += (x[k] ?? 0) * Math.cos(a); dy += (x[k] ?? 0) * Math.sin(a); }
  return [maxMm * dx, maxMm * dy];
}
