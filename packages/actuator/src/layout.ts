/** Normalized grid positions (0..1) for cols x rows actuators, row-major from the top-left. */
export function gridPositions(cols: number, rows: number): { x: Float32Array; y: Float32Array } {
  const n = Math.max(0, cols) * Math.max(0, rows);
  const x = new Float32Array(n), y = new Float32Array(n);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    x[r * cols + c] = cols > 1 ? c / (cols - 1) : 0.5;
    y[r * cols + c] = rows > 1 ? r / (rows - 1) : 0.5;
  }
  return { x, y };
}

/** Ripple envelope at distance d, `age` seconds after the trigger: a ring moving outward that fades over time. */
export function rippleValue(d: number, age: number, speed: number, width: number, decay: number): number {
  if (age < 0) return 0;
  const z = (d - speed * age) / Math.max(width, 1e-6);
  return Math.exp(-decay * age) * Math.exp(-z * z);
}
