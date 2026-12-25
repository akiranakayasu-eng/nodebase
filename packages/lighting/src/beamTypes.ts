// The beam's state as plain data (no GDTF here, so stage / rig code can use it without the GDTF package or its dependencies).
// 灯体の状態の型だけ（GDTF に依存しない）。ステージ・rig はこちらを使う。
export interface BeamState {
  /** 単位ベクトル。pan=0・tilt=0 で真下（0,-1,0）、tilt を増やすと +z 側へ倒れる。 / Unit vector; straight down at pan=0, tilt=0. */
  direction: [number, number, number];
  color: [number, number, number]; // 0..1
  intensity: number; // 0..1
  panDeg: number;
  tiltDeg: number;
}
