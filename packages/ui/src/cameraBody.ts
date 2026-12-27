// The body found (not the depth-sensor stream of senseBody.ts) in the shared camera picture (MediaPipe Pose Landmarker, 33 points), as plain numbers. The hand camera (senseHand.ts) runs
// the detector next to the hands when an app asks for it (`setHandBody`); this file holds the latest body for whoever reads it. App-neutral.
import type { Landmark } from "../../analysis/src";

/** One body: 33 points in the picture (x, y in 0..1, y down, not mirrored), the same points in space (metres, hip-centred; x right, y down, z away from the camera) and how sure the detector is that each point is in view (0..1). */
export interface CameraBody { points: Float32Array; world: Float32Array; visible: Float32Array; /** when the picture was taken, seconds on the page's clock */ time: number }
export interface CameraBodySource { set(image: Landmark[] | null, world?: Landmark[] | null, taken?: number): void; /** the body now in view, or null */ get(): CameraBody | null }
export const CAMERA_BODY_POINTS = 33;
/** Shoulder, elbow and wrist of each of the person's own arms. */
export const CAMERA_BODY_ARMS: Record<"left" | "right", readonly [number, number, number]> = { left: [11, 13, 15], right: [12, 14, 16] };
/** Holds the latest body between the camera loop (writes) and its readers. Not refreshed for `staleSec` = gone. */
export function createCameraBodySource(now: () => number = () => performance.now() / 1000, staleSec = 0.7): CameraBodySource {
  let v: CameraBody | null = null, t = 0;
  return {
    set(image, world, taken) {
      if (!image || image.length < CAMERA_BODY_POINTS || !world || world.length < CAMERA_BODY_POINTS) { v = null; return; }
      const n = CAMERA_BODY_POINTS; t = now();
      v = { points: Float32Array.from({ length: n * 2 }, (_, i) => (i % 2 ? image[i >> 1].y : image[i >> 1].x)), world: Float32Array.from({ length: n * 3 }, (_, i) => { const p = world[(i / 3) | 0]; return [p.x, p.y, p.z ?? 0][i % 3]; }), visible: Float32Array.from({ length: n }, (_, i) => (image[i] as Landmark & { visibility?: number }).visibility ?? 0), time: taken ?? t };
    },
    get: () => (v && now() - t <= staleSec ? v : null),
  };
}
export const cameraBody: CameraBodySource = createCameraBodySource();
