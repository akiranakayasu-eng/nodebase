// TEST-ONLY synthetic dancers. They are not a model of how people dance: every pose is a fixed stick figure (rigid, with the hands raised in a
// scripted way) that walks on a scripted path, so the feature maths can be checked against hand-computed answers. Marked origin "synthetic".
import { BODY_JOINTS } from "../../analysis/src";
import type { VenueBody, VenueFrame } from "./venue";

/** A stick figure standing at (x,z) facing +z; handsUp 0..1 lifts both hands from hip height to overhead; arms spread sideways by `spread` metres. */
export function stickFigure(id: number, x: number, z: number, handsUp = 0, spread = 0.6): VenueBody {
  const pos: Record<string, [number, number, number]> = {
    pelvis: [0, 1.0, 0], spine_navel: [0, 1.15, 0], spine_chest: [0, 1.3, 0], neck: [0, 1.5, 0], head: [0, 1.65, 0], nose: [0, 1.65, 0.1],
    hip_l: [-0.1, 0.95, 0], knee_l: [-0.1, 0.5, 0], ankle_l: [-0.1, 0.1, 0], foot_l: [-0.1, 0.0, 0.1],
    hip_r: [0.1, 0.95, 0], knee_r: [0.1, 0.5, 0], ankle_r: [0.1, 0.1, 0], foot_r: [0.1, 0.0, 0.1],
  };
  for (const s of [-1, 1]) { const n = s < 0 ? "l" : "r"; const hy = 1.0 + handsUp * 1.0; pos[`clavicle_${n}`] = [s * 0.05, 1.45, 0]; pos[`shoulder_${n}`] = [s * 0.2, 1.45, 0]; pos[`elbow_${n}`] = [s * (0.2 + spread / 2), (1.45 + hy) / 2, 0]; pos[`wrist_${n}`] = [s * (0.2 + spread), hy, 0]; pos[`hand_${n}`] = [s * (0.2 + spread), hy, 0]; pos[`handtip_${n}`] = pos[`hand_${n}`]; pos[`thumb_${n}`] = pos[`hand_${n}`]; pos[`eye_${n}`] = [s * 0.03, 1.67, 0.08]; pos[`ear_${n}`] = [s * 0.08, 1.65, 0]; }
  return { id, joints: BODY_JOINTS.map((n) => { const p = pos[n] ?? [0, 1, 0]; return { x: x + p[0], y: p[1], z: z + p[2], conf: 1 }; }) };
}
/** One dancer walking from (x0,z0) to (x1,z1) at constant speed, hands rising from 0 to 1, sampled at `fps` for `seconds`. */
export function walkingTake(x0: number, z0: number, x1: number, z1: number, seconds: number, fps = 30, partner?: [number, number]): VenueFrame[] {
  const n = Math.round(seconds * fps) + 1;
  return Array.from({ length: n }, (_, i) => { const u = i / (n - 1); const bodies = [stickFigure(0, x0 + (x1 - x0) * u, z0 + (z1 - z0) * u, u)]; if (partner) bodies.push(stickFigure(1, partner[0], partner[1])); return { t: i / fps, bodies }; });
}
