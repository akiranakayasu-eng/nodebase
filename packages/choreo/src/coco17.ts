// Reader for 17-joint COCO-order 3D keypoints (e.g. the public AIST++ `keypoints3d`: array [frames][17][x,y,z], centimetres, y up, 60 fps).
// Only what the data says is used: COCO has no pelvis, head-top or hand joint, so
//   pelvis = midpoint of the two hips (derived), hand_* = the wrist position (the closest joint there is), head / neck / spine joints stay missing (conf 0).
// The floor: the dataset's y is not floor-zero (its lowest ankle is ~0.7 m up). The floor is derived as the lowest ankle height in the whole take
// (a derived value, shown as such); `floorY` can be given instead. The room is unknown for such data, so wall distance is not computed.
import { BODY_JOINTS } from "../../analysis/src";
import type { Pt, VenueFrame } from "./venue";

export const COCO17 = ["nose", "eye_l", "eye_r", "ear_l", "ear_r", "shoulder_l", "shoulder_r", "elbow_l", "elbow_r", "wrist_l", "wrist_r", "hip_l", "hip_r", "knee_l", "knee_r", "ankle_l", "ankle_r"] as const;
export interface Coco17Options { /** metres per input unit (0.01 for centimetres) */ unit?: number; fps?: number; /** input-unit height of the floor; default = lowest ankle of the take */ floorY?: number }
/** `data` is a flat Float32/64 array of frames*17*3 numbers. */
export function fromCoco17(data: ArrayLike<number>, o: Coco17Options = {}): { frames: VenueFrame[]; floorY: number } {
  const unit = o.unit ?? 0.01, fps = o.fps ?? 60, n = Math.floor(data.length / 51); let floorY = o.floorY;
  const at = (f: number, j: number): [number, number, number] => [data[f * 51 + j * 3], data[f * 51 + j * 3 + 1], data[f * 51 + j * 3 + 2]];
  if (floorY === undefined) { floorY = Infinity; for (let f = 0; f < n; f++) for (const j of [15, 16]) floorY = Math.min(floorY, at(f, j)[1]); }
  const fy = floorY, none: Pt = { x: 0, y: 0, z: 0, conf: 0 };
  const pt = (v: [number, number, number]): Pt => ({ x: v[0] * unit, y: (v[1] - fy) * unit, z: v[2] * unit, conf: Number.isFinite(v[0] + v[1] + v[2]) ? 1 : 0 });
  const frames: VenueFrame[] = Array.from({ length: n }, (_, f) => {
    const joints: Pt[] = BODY_JOINTS.map(() => ({ ...none }));
    const put = (name: string, p: Pt) => { const i = (BODY_JOINTS as readonly string[]).indexOf(name); if (i >= 0) joints[i] = p; };
    COCO17.forEach((name, j) => { const p = pt(at(f, j)); put(name, p); if (name === "wrist_l") { put("hand_l", p); } if (name === "wrist_r") { put("hand_r", p); } });
    const hl = at(f, 11), hr = at(f, 12); put("pelvis", pt([(hl[0] + hr[0]) / 2, (hl[1] + hr[1]) / 2, (hl[2] + hr[2]) / 2]));
    return { t: f / fps, bodies: [{ id: 0, joints }] };
  });
  return { frames, floorY: fy };
}
