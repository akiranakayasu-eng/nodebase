// 3D ビューの描画（Canvas 2D の簡易透視投影。描画先は構造だけ決めた Ctx2D なので DOM なしで試験できる）。
// 3D stage view: simple perspective projection onto a Canvas 2D context (structural Ctx2D, testable without a DOM).
import type { BeamState } from "./beamTypes";

export type Vec3 = [number, number, number];
export interface Camera { yawDeg: number; pitchDeg: number; distance: number; width: number; height: number; focal?: number; /** world point the camera looks at (default the origin); with it the point sits at the middle of the picture */ target?: Vec3 }
export interface StageFixture { id: string; position: Vec3; beam: BeamState }

export const defaultCamera = (width: number, height: number): Camera => ({ yawDeg: 25, pitchDeg: 30, distance: 9, width, height });

/** World (x right, y up, z toward the audience) -> screen. Returns null behind the camera. */
export function project(p0: Vec3, cam: Camera): { x: number; y: number; depth: number } | null {
  const t = cam.target; const p: Vec3 = t ? [p0[0] - t[0], p0[1] - t[1], p0[2] - t[2]] : p0;
  const yaw = (cam.yawDeg * Math.PI) / 180, pit = (cam.pitchDeg * Math.PI) / 180;
  const cx = Math.cos(yaw), sx = Math.sin(yaw);
  // rotate around the vertical axis, then tilt the camera down by pitch
  const x1 = p[0] * cx - p[2] * sx;
  const z1 = p[0] * sx + p[2] * cx;
  const cp = Math.cos(pit), sp = Math.sin(pit);
  const y2 = p[1] * cp - z1 * sp;
  const z2 = p[1] * sp + z1 * cp;
  const depth = cam.distance - z2;
  if (depth <= 0.1) return null;
  const f = (cam.focal ?? Math.min(cam.width, cam.height) * 1.1) / depth;
  return { x: cam.width / 2 + x1 * f, y: cam.height * (t ? 0.5 : 0.62) - y2 * f, depth };
}

/** Where the beam centre line meets the floor (y = 0); a short fixed length if it points up or sideways. */
export function floorHit(pos: Vec3, dir: Vec3): Vec3 {
  if (dir[1] < -0.05) { const t = pos[1] / -dir[1]; return [pos[0] + dir[0] * t, 0, pos[2] + dir[2] * t]; }
  return [pos[0] + dir[0] * 3, Math.max(0, pos[1] + dir[1] * 3), pos[2] + dir[2] * 3];
}

export interface Ctx2D {
  fillStyle: string; strokeStyle: string; lineWidth: number; globalAlpha: number;
  clearRect(x: number, y: number, w: number, h: number): void;
  fillRect(x: number, y: number, w: number, h: number): void;
  beginPath(): void; moveTo(x: number, y: number): void; lineTo(x: number, y: number): void; closePath(): void;
  arc(x: number, y: number, r: number, a0: number, a1: number): void;
  fill(): void; stroke(): void;
  /** optional so a minimal test context still works; the labels use them when they exist */
  font?: string; textAlign?: string; textBaseline?: string; fillText?(t: string, x: number, y: number): void;
}

const rgb = (c: [number, number, number]) => `rgb(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)})`;

export function drawStage(ctx: Ctx2D, fixtures: StageFixture[], cam: Camera, colors = { bg: "#0b0d12", grid: "#2a3140", fixture: "#9aa4b5" }): void {
  ctx.globalAlpha = 1;
  ctx.fillStyle = colors.bg;
  ctx.fillRect(0, 0, cam.width, cam.height);
  // floor grid: 1 m lines, -6..6 m
  ctx.strokeStyle = colors.grid; ctx.lineWidth = 1;
  for (let i = -6; i <= 6; i++) {
    for (const [a, b] of [[[i, 0, -6], [i, 0, 6]], [[-6, 0, i], [6, 0, i]]] as [Vec3, Vec3][]) {
      const p = project(a, cam), q = project(b, cam);
      if (!p || !q) continue;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
    }
  }
  // far fixtures first so that near beams paint over them
  const items = fixtures.map((f) => ({ f, p: project(f.position, cam) })).filter((i) => i.p).sort((a, b) => b.p!.depth - a.p!.depth);
  for (const { f, p } of items) {
    const hit = floorHit(f.position, f.beam.direction);
    const q = project(hit, cam);
    if (!q || !p) continue;
    const a = f.beam.intensity;
    const hitsFloor = f.beam.direction[1] < -0.05;
    if (a > 0.01 && !hitsFloor) {
      // a beam that does not reach the floor: just the centre line
      ctx.strokeStyle = rgb(f.beam.color); ctx.lineWidth = 2; ctx.globalAlpha = 0.9 * a;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
    }
    if (a > 0.01 && hitsFloor) {
      // light cone: a thin triangle to the floor spot, plus the spot itself
      const r = Math.max(4, 26 * (cam.distance / q.depth)); // nearer spots look larger
      ctx.fillStyle = rgb(f.beam.color);
      ctx.globalAlpha = 0.18 * a;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x - r, q.y); ctx.lineTo(q.x + r, q.y); ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 0.65 * a;
      ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = rgb(f.beam.color); ctx.lineWidth = 2; ctx.globalAlpha = 0.9 * a;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = colors.fixture;
    ctx.beginPath(); ctx.arc(p.x, p.y, 6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}
