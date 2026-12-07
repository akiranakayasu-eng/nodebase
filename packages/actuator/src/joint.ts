export const wireAnglesDeg = [150, 30, 270] as const;
/** Tip deflection (mm) of one 3-wire joint from wire displacements x_A, x_B, x_C. */
export function jointTip(a: number, b: number, c: number, maxMm = 20): [number, number] {
  const xs = [a, b, c];
  let tx = 0, ty = 0;
  for (let i = 0; i < 3; i++) {
    const th = (wireAnglesDeg[i] * Math.PI) / 180;
    tx += xs[i] * Math.cos(th);
    ty += xs[i] * Math.sin(th);
  }
  return [maxMm * tx, maxMm * ty];
}
