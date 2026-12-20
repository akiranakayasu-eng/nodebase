// Choreo Scope (app side). Venue coordinates: metres, x right, y UP, z forward; the floor is y = 0.
// The depth-camera stream (@nodebase/analysis BodyFrame) is camera-frame: x right, y DOWN, z away from the sensor.
import { BODY_JOINTS, JOINT_COUNT, type BodyFrame } from "../../analysis/src";

export interface Room { /** x range, metres */ x: [number, number]; /** z range, metres */ z: [number, number]; /** ceiling height, metres (0 = unknown) */ height: number }
/** Where the sensor sits in the venue: position of its lens and yaw (rad, about the up axis) and pitch (rad, + = looking down). */
export interface CameraPose { pos: [number, number, number]; yaw: number; pitch: number }
export interface Pt { x: number; y: number; z: number; conf: number }
/** One person, 32 joints in venue coordinates (joint order = BODY_JOINTS). */
export interface VenueBody { id: number; joints: Pt[] }
export interface VenueFrame { t: number; bodies: VenueBody[] }

/** Camera frame -> venue frame: undo the pitch (about x), flip y to up, rotate by yaw, move to the sensor position. */
export function toVenue(f: BodyFrame, cam: CameraPose): VenueFrame {
  const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch), cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
  return { t: f.t, bodies: f.bodies.map((b) => ({ id: b.id, joints: Array.from({ length: JOINT_COUNT }, (_, k) => {
    const i = k * 4, x = b.joints[i], y = -b.joints[i + 1], z = b.joints[i + 2]; // y up
    const y1 = y * cp - z * sp, z1 = y * sp + z * cp;                         // pitch (down-looking camera: forward axis tilts towards the floor)
    return { x: cam.pos[0] + x * cy + z1 * sy, y: cam.pos[1] + y1, z: cam.pos[2] - x * sy + z1 * cy, conf: b.joints[i + 3] };
  }) })) };
}
export const J = (name: (typeof BODY_JOINTS)[number]): number => BODY_JOINTS.indexOf(name);
