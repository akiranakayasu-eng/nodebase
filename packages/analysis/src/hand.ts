// Vision features as pure functions over landmark arrays (MediaPipe Hands: 21 points; x,y in 0..1 image space, y down). Plain numbers any app can wire into nodes.
export interface Landmark { x: number; y: number; z?: number }
const dist = (a: Landmark, b: Landmark) => Math.hypot(a.x - b.x, a.y - b.y);

export interface HandFeatures { x: number; y: number; openness: number; pinch: number; present: 0 | 1 }
export const NO_HAND: HandFeatures = { x: 0.5, y: 0.5, openness: 0, pinch: 0, present: 0 };
/** Hand centre (palm), how open the hand is (fingertips away from the wrist, relative to hand size) and thumb-index pinch. x is mirrored by default (selfie view). */
export function handFeatures(lm: Landmark[] | null | undefined, mirror = true): HandFeatures {
  if (!lm || lm.length < 21) return NO_HAND;
  const palm = [0, 5, 9, 13, 17].map((i) => lm[i]), cx = palm.reduce((s, p) => s + p.x, 0) / 5, cy = palm.reduce((s, p) => s + p.y, 0) / 5;
  const size = Math.max(1e-6, dist(lm[0], lm[9])); // wrist -> middle-finger base
  const tips = [4, 8, 12, 16, 20].map((i) => dist(lm[0], lm[i]) / size), openness = Math.min(1, Math.max(0, (tips.reduce((a, b) => a + b, 0) / 5 - 1) / 1.2));
  const pinch = Math.min(1, Math.max(0, 1 - dist(lm[4], lm[8]) / size));
  return { x: mirror ? 1 - cx : cx, y: cy, openness, pinch, present: 1 };
}
