import { jointTip } from "./joint";
/** Simple 2-segment leg: vector sum of the two segments' tip deflections (rotation of segment 2 ignored). */
export function legTip(j1: [number, number, number], j2: [number, number, number], maxMm1 = 20, maxMm2 = 20): [number, number] {
  const a = jointTip(j1[0], j1[1], j1[2], maxMm1), b = jointTip(j2[0], j2[1], j2[2], maxMm2);
  return [a[0] + b[0], a[1] + b[1]];
}
