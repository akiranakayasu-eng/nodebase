// 数千本を置く面（Install）。平面・うねる面（雲形）・Stanford Bunny。座標は 0..1 前後、法線は外向き（触手の根元の向き）。
// Surfaces to place thousands of tentacles on: plane, wavy sheet, Stanford Bunny. Coordinates around 0..1; normals point outward (the tentacle's root direction).
import { BUNNY_B64, BUNNY_POINTS } from "./bunny-data";
import { gridPositions } from "./layout";

export type SurfaceKind = "plane" | "wave" | "bunny";
export interface SurfacePoints { x: Float32Array; y: Float32Array; z: Float32Array; nx: Float32Array; ny: Float32Array; nz: Float32Array }
export const surfaceKinds: SurfaceKind[] = ["plane", "wave", "bunny"];

const alloc = (n: number): SurfacePoints => ({ x: new Float32Array(n), y: new Float32Array(n), z: new Float32Array(n), nx: new Float32Array(n), ny: new Float32Array(n), nz: new Float32Array(n) });
const wave = (u: number, v: number) => 0.08 * Math.sin(u * 6.28 * 1.5) + 0.06 * Math.cos(v * 6.28 * 1.2 + u * 2);

let bunnyCache: { buf: Uint8Array } | null = null;
const bunnyBytes = (): Uint8Array => {
  if (bunnyCache) return bunnyCache.buf;
  const bin = (globalThis as unknown as { atob(s: string): string }).atob(BUNNY_B64), buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  bunnyCache = { buf }; return buf;
};

/** `count` points on a surface, deterministic. Plane/wave: a grid of `cols` columns. Bunny: the first `count` of 4000 area-weighted points (max 4000). */
export function surfacePoints(kind: SurfaceKind, count: number, cols = Math.ceil(Math.sqrt(count))): SurfacePoints {
  const n = Math.max(1, Math.round(count));
  if (kind === "bunny") {
    const m = Math.min(n, BUNNY_POINTS), p = alloc(m), dv = new DataView(bunnyBytes().buffer);
    for (let i = 0; i < m; i++) {
      const o = i * 9;
      p.x[i] = dv.getInt16(o, true) / 16000; p.y[i] = dv.getInt16(o + 2, true) / 16000; p.z[i] = dv.getInt16(o + 4, true) / 16000;
      p.nx[i] = dv.getInt8(o + 6) / 127; p.ny[i] = dv.getInt8(o + 7) / 127; p.nz[i] = dv.getInt8(o + 8) / 127;
    }
    return p;
  }
  const c = Math.max(1, Math.round(cols)), rows = Math.ceil(n / c), g = gridPositions(c, rows), p = alloc(n);
  for (let i = 0; i < n; i++) {
    const u = g.x[i], v = g.y[i];
    p.x[i] = u - 0.5; p.z[i] = v - 0.5;
    if (kind === "plane") { p.y[i] = 0; p.ny[i] = 1; continue; }
    p.y[i] = wave(u, v);
    const e = 1e-3, dx = (wave(u + e, v) - wave(u - e, v)) / (2 * e), dz = (wave(u, v + e) - wave(u, v - e)) / (2 * e), l = Math.hypot(dx, 1, dz);
    p.nx[i] = -dx / l; p.ny[i] = 1 / l; p.nz[i] = -dz / l;
  }
  return p;
}
