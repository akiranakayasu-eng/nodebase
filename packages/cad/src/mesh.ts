// Triangle meshes as plain arrays (no three.js): positions xyz (mm), indices into them, three per triangle.
export interface CadMesh { positions: Float32Array; indices: Uint32Array }

export function fromBase64(b64: string): Uint8Array {
  const T = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"; const L = new Int16Array(128).fill(-1); for (let i = 0; i < 64; i++) L[T.charCodeAt(i)] = i;
  const s = b64.replace(/[^A-Za-z0-9+/]/g, ""); const out = new Uint8Array(Math.floor((s.length * 3) / 4)); let o = 0;
  for (let i = 0; i < s.length; i += 4) {
    const a = L[s.charCodeAt(i)], b = L[s.charCodeAt(i + 1)], c = i + 2 < s.length ? L[s.charCodeAt(i + 2)] : 0, d = i + 3 < s.length ? L[s.charCodeAt(i + 3)] : 0;
    const v = (a << 18) | (b << 12) | (c << 6) | d; out[o++] = (v >> 16) & 255; if (i + 2 < s.length && o < out.length) out[o++] = (v >> 8) & 255; if (i + 3 < s.length && o < out.length) out[o++] = v & 255;
  }
  return out.subarray(0, o);
}
const aligned = (u: Uint8Array) => (u.byteOffset % 4 === 0 ? u : u.slice());
export const f32FromBase64 = (b: string) => { const u = aligned(fromBase64(b)); return new Float32Array(u.buffer, u.byteOffset, u.byteLength / 4); };
export const u32FromBase64 = (b: string) => { const u = aligned(fromBase64(b)); return new Uint32Array(u.buffer, u.byteOffset, u.byteLength / 4); };

/** Axis-aligned bounds of a mesh. */
export function bounds(m: CadMesh): { min: [number, number, number]; max: [number, number, number] } {
  const min: [number, number, number] = [Infinity, Infinity, Infinity], max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < m.positions.length; i += 3) for (let k = 0; k < 3; k++) { const v = m.positions[i + k]; if (v < min[k]) min[k] = v; if (v > max[k]) max[k] = v; }
  return { min, max };
}

function closestOnTri(p: number[], a: number[], b: number[], c: number[]): number[] {
  // Ericson, Real-Time Collision Detection 5.1.5
  const sub = (x: number[], y: number[]) => [x[0] - y[0], x[1] - y[1], x[2] - y[2]], dot = (x: number[], y: number[]) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2];
  const add = (x: number[], y: number[], t: number) => [x[0] + y[0] * t, x[1] + y[1] * t, x[2] + y[2] * t];
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a); const d1 = dot(ab, ap), d2 = dot(ac, ap); if (d1 <= 0 && d2 <= 0) return a;
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp); if (d3 >= 0 && d4 <= d3) return b;
  const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) return add(a, ab, d1 / (d1 - d3));
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp); if (d6 >= 0 && d5 <= d6) return c;
  const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) return add(a, ac, d2 / (d2 - d6));
  const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return add(b, sub(c, b), (d4 - d3) / (d4 - d3 + (d5 - d6)));
  const den = 1 / (va + vb + vc), v = vb * den, w = vc * den; return add(add(a, ab, v), ac, w);
}

/**
 * Deviation of mesh `a` from mesh `b`: for every vertex of `a`, the distance to the nearest point on `b`'s surface (mm).
 * Uses a uniform grid of `b`'s triangles; distances beyond `maxDist` are reported as maxDist. For deviation maps and checks.
 */
export function deviation(a: CadMesh, b: CadMesh, maxDist = 10, cell = 2): Float32Array {
  const P = b.positions, I = b.indices, bb = bounds(b); const lo = bb.min.map((v) => v - maxDist);
  const dims = [0, 1, 2].map((k) => Math.max(1, Math.ceil((bb.max[k] + maxDist - lo[k]) / cell)));
  const grid = new Map<number, number[]>(); const key = (x: number, y: number, z: number) => (x * dims[1] + y) * dims[2] + z;
  for (let t = 0; t < I.length; t += 3) {
    const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) { const v = P[I[t + j] * 3 + k]; mn[k] = Math.min(mn[k], v); mx[k] = Math.max(mx[k], v); }
    const c0 = mn.map((v, k) => Math.floor((v - lo[k]) / cell)), c1 = mx.map((v, k) => Math.floor((v - lo[k]) / cell));
    for (let x = c0[0]; x <= c1[0]; x++) for (let y = c0[1]; y <= c1[1]; y++) for (let z = c0[2]; z <= c1[2]; z++) { const g = key(x, y, z); let l = grid.get(g); if (!l) grid.set(g, (l = [])); l.push(t); }
  }
  const out = new Float32Array(a.positions.length / 3); const rings = Math.ceil(maxDist / cell);
  for (let i = 0; i < out.length; i++) {
    const p = [a.positions[i * 3], a.positions[i * 3 + 1], a.positions[i * 3 + 2]]; const c = p.map((v, k) => Math.floor((v - lo[k]) / cell)); let best = maxDist;
    for (let r = 0; r <= rings && best > (r - 1) * cell; r++) {
      for (let x = c[0] - r; x <= c[0] + r; x++) for (let y = c[1] - r; y <= c[1] + r; y++) for (let z = c[2] - r; z <= c[2] + r; z++) {
        if (Math.max(Math.abs(x - c[0]), Math.abs(y - c[1]), Math.abs(z - c[2])) !== r) continue;
        if (x < 0 || y < 0 || z < 0 || x >= dims[0] || y >= dims[1] || z >= dims[2]) continue; const l = grid.get(key(x, y, z)); if (!l) continue;
        for (const t of l) { const q = closestOnTri(p, [P[I[t] * 3], P[I[t] * 3 + 1], P[I[t] * 3 + 2]], [P[I[t + 1] * 3], P[I[t + 1] * 3 + 1], P[I[t + 1] * 3 + 2]], [P[I[t + 2] * 3], P[I[t + 2] * 3 + 1], P[I[t + 2] * 3 + 2]]);
          const d = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); if (d < best) best = d; }
      }
    }
    out[i] = best;
  }
  return out;
}
