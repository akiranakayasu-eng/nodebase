// 3D stage view, scene form (app-neutral): the app hands over a list of fixtures (id, place, aim, kind, shape), a room, people and haze, and each frame the
// look of every fixture (intensity, colour). No app or fixture names here. Drawing is painter's order on a Canvas 2D context: everything is sorted by
// depth and the opaque things (people, walls' edges) are drawn over what is farther, while light (beams, spots) is translucent. So a person is opaque and
// hides what is behind them, the way a normal 3D depth test would; a beam in front of a person is drawn over the person. / Testable without a DOM.
import { project, floorHit, type Camera, type Ctx2D, type Vec3 } from "./stage";

export type StageShape = "round" | "panel";
export type StageView = "home" | "top" | "front" | "side";
/** A fixture as the app lays it out. Position in metres (x right, y up, z toward the audience); aim as pan/tilt degrees (0/0 = straight down; tilt leans toward +z, pan turns around the vertical axis) or a direction vector. */
export interface StageLight { id: string; position: Vec3; pan?: number; tilt?: number; direction?: Vec3; /** opaque to the base, e.g. "moving", "par" */ kind?: string; shape?: StageShape; /** full beam angle in degrees (default 30) */ beamDeg?: number }
/** What a fixture looks like right now. The app gives this every frame. */
export interface StageLook { intensity: number; color: [number, number, number] }
export interface StageRoom { width: number; depth: number; height: number; /** walls to draw (default back, left, right) */ walls?: ("back" | "left" | "right" | "front")[] }
export interface StagePerson { x: number; z: number; pose?: "stand" | "sit"; /** metres, default 1.7 standing / 1.2 sitting */ height?: number }
export interface StageScene { room: StageRoom; lights: StageLight[]; people?: StagePerson[]; /** 0..1: how visible the beams are in the air */ haze?: number }
export const defaultRoom = (): StageRoom => ({ width: 5.5, depth: 7.5, height: 3 });

const rgb = (c: [number, number, number]) => `rgb(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)})`;
const clamp01 = (v: number) => Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0));
const norm = (v: Vec3): Vec3 => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** The unit direction a light points in. */
export function lightDirection(l: StageLight): Vec3 {
  if (l.direction) return norm(l.direction);
  const p = ((l.pan ?? 0) * Math.PI) / 180, t = ((l.tilt ?? 0) * Math.PI) / 180;
  return [Math.sin(t) * Math.sin(p), -Math.cos(t), Math.sin(t) * Math.cos(p)];
}

/** A camera for one of the fixed views, as close as it can be while the whole room stays inside the picture (found by looking at the room's 8 corners). */
export function viewCamera(view: StageView, room: StageRoom, width: number, height: number): Camera {
  const { width: w, depth: d, height: h } = room;
  const pose = { top: { yawDeg: 0, pitchDeg: 89, target: [0, 0, 0] as Vec3 }, front: { yawDeg: 0, pitchDeg: 4, target: [0, h / 2, 0] as Vec3 }, side: { yawDeg: 90, pitchDeg: 4, target: [0, h / 2, 0] as Vec3 }, home: { yawDeg: 28, pitchDeg: 24, target: [0, h / 2, 0] as Vec3 } }[view] ?? { yawDeg: 28, pitchDeg: 24, target: [0, h / 2, 0] as Vec3 };
  const corners: Vec3[] = []; for (const x of [-w / 2, w / 2]) for (const y of [0, h]) for (const z of [-d / 2, d / 2]) corners.push([x, y, z]);
  const fits = (distance: number) => { const cam: Camera = { ...pose, width, height, distance }; return corners.every((c) => { const p = project(c, cam); return p && p.x > width * 0.04 && p.x < width * 0.96 && p.y > height * 0.04 && p.y < height * 0.96; }); };
  let lo = 1, hi = 400; if (!fits(hi)) return { ...pose, width, height, distance: hi };
  for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (fits(m)) hi = m; else lo = m; }
  return { ...pose, width, height, distance: hi };
}

type Item = { depth: number; draw(): void };

/** Draw the scene. `looks` gives every fixture's current look by id (missing = dark). */
export function drawStageScene(ctx: Ctx2D, scene: StageScene, looks: Record<string, StageLook | undefined>, cam: Camera, colors = { bg: "#0b0d12", floor: "#141821", grid: "#232a37", wall: "#2a3140", fixture: "#9aa4b5", person: "#3b4252", personEdge: "#6b7488" }): void {
  const { room } = scene, haze = clamp01(scene.haze ?? 0.3);
  const hw = room.width / 2, hd = room.depth / 2, H = room.height;
  ctx.globalAlpha = 1; ctx.fillStyle = colors.bg; ctx.fillRect(0, 0, cam.width, cam.height);
  const poly = (pts: Vec3[], fill?: string, stroke?: string, alpha = 1, lw = 1): number | null => {
    const q = pts.map((p) => project(p, cam)); if (q.some((x) => !x)) return null;
    ctx.globalAlpha = alpha; ctx.beginPath(); ctx.moveTo(q[0]!.x, q[0]!.y); for (let i = 1; i < q.length; i++) ctx.lineTo(q[i]!.x, q[i]!.y); ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
    return q.reduce((a, x) => a + x!.depth, 0) / q.length;
  };
  // floor and grid (1 m)
  poly([[-hw, 0, -hd], [hw, 0, -hd], [hw, 0, hd], [-hw, 0, hd]], colors.floor);
  ctx.strokeStyle = colors.grid; ctx.lineWidth = 1; ctx.globalAlpha = 1;
  for (let x = Math.ceil(-hw); x <= hw; x++) { const a = project([x, 0, -hd], cam), b = project([x, 0, hd], cam); if (a && b) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); } }
  for (let z = Math.ceil(-hd); z <= hd; z++) { const a = project([-hw, 0, z], cam), b = project([hw, 0, z], cam); if (a && b) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); } }
  // walls (translucent, with an edge), far ones first
  const walls = room.walls ?? ["back", "left", "right"];
  const wallQuad: Record<string, Vec3[]> = { back: [[-hw, 0, -hd], [hw, 0, -hd], [hw, H, -hd], [-hw, H, -hd]], front: [[-hw, 0, hd], [hw, 0, hd], [hw, H, hd], [-hw, H, hd]], left: [[-hw, 0, -hd], [-hw, 0, hd], [-hw, H, hd], [-hw, H, -hd]], right: [[hw, 0, -hd], [hw, 0, hd], [hw, H, hd], [hw, H, -hd]] };
  const wd = walls.map((w) => { const q = wallQuad[w].map((p) => project(p, cam)); return { w, depth: q.every((x) => x) ? q.reduce((a, x) => a + x!.depth, 0) / 4 : -1 }; }).filter((x) => x.depth >= 0).sort((a, b) => b.depth - a.depth);
  for (const { w } of wd) poly(wallQuad[w], colors.wall, colors.grid, 0.22);

  const items: Item[] = [];
  for (const l of scene.lights) {
    const look = looks[l.id]; const a = clamp01(look?.intensity ?? 0); const col = look?.color ?? [1, 1, 1];
    const dir = lightDirection(l); const half = (((l.beamDeg ?? 30) / 2) * Math.PI) / 180;
    const pos = project(l.position, cam); if (!pos) continue;
    const hitsFloor = dir[1] < -0.05; const hit = floorHit(l.position, dir); const dist = Math.hypot(hit[0] - l.position[0], hit[1] - l.position[1], hit[2] - l.position[2]);
    const hp = project(hit, cam);
    // light: a cone to the floor (a ring of 20 points around the spot), more visible with haze
    if (a > 0.01 && hp) items.push({ depth: (pos.depth + hp.depth) / 2, draw() {
      const r = hitsFloor ? Math.tan(half) * dist : 0.2; const u = norm(cross(dir, Math.abs(dir[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), v = cross(dir, u);
      const ring: Vec3[] = []; for (let i = 0; i < 20; i++) { const t = (i / 20) * Math.PI * 2; ring.push([hit[0] + (u[0] * Math.cos(t) + v[0] * Math.sin(t)) * r, hit[1] + (u[1] * Math.cos(t) + v[1] * Math.sin(t)) * r, hit[2] + (u[2] * Math.cos(t) + v[2] * Math.sin(t)) * r]); }
      const rp = ring.map((p) => project(p, cam)); if (rp.some((x) => !x)) return;
      ctx.fillStyle = rgb(col as [number, number, number]);
      if (hitsFloor) {
        // spot on the floor, then the cone: the cone is faint without haze and clear with it
        ctx.globalAlpha = 0.55 * a; ctx.beginPath(); ctx.moveTo(rp[0]!.x, rp[0]!.y); for (let i = 1; i < 20; i++) ctx.lineTo(rp[i]!.x, rp[i]!.y); ctx.closePath(); ctx.fill();
        const cone = (0.04 + 0.34 * haze) * a; if (cone > 0.005) for (let i = 0; i < 20; i += 2) { ctx.globalAlpha = cone; ctx.beginPath(); ctx.moveTo(pos.x, pos.y); ctx.lineTo(rp[i]!.x, rp[i]!.y); ctx.lineTo(rp[(i + 1) % 20]!.x, rp[(i + 1) % 20]!.y); ctx.closePath(); ctx.fill(); }
      }
      ctx.strokeStyle = rgb(col as [number, number, number]); ctx.lineWidth = 2; ctx.globalAlpha = 0.7 * a; ctx.beginPath(); ctx.moveTo(pos.x, pos.y); ctx.lineTo(hp.x, hp.y); ctx.stroke();
    } });
    // the fixture body (opaque): round = a disc, panel = a flat square facing the aim
    items.push({ depth: pos.depth, draw() {
      ctx.globalAlpha = 1; ctx.fillStyle = a > 0.01 ? rgb(col as [number, number, number]) : colors.fixture;
      if (l.shape === "panel") {
        const u = norm(cross(dir, Math.abs(dir[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), v = cross(dir, u); const s = 0.22;
        const corners: Vec3[] = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([i, j]) => [l.position[0] + (u[0] * i + v[0] * j) * s, l.position[1] + (u[1] * i + v[1] * j) * s, l.position[2] + (u[2] * i + v[2] * j) * s]);
        poly(corners, ctx.fillStyle as string, colors.fixture, 1, 2);
      } else { const f = pos.depth > 0.1 ? (cam.focal ?? Math.min(cam.width, cam.height) * 1.1) / pos.depth : 1; ctx.beginPath(); ctx.arc(pos.x, pos.y, Math.max(3, 0.13 * f), 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = colors.fixture; ctx.lineWidth = 2; ctx.stroke(); }
    } });
  }
  // people: opaque figures standing on the floor (a body and a head, drawn upright to the screen)
  for (const pr of scene.people ?? []) {
    const foot = project([pr.x, 0, pr.z], cam); const sit = pr.pose === "sit"; const ht = pr.height ?? (sit ? 1.2 : 1.7); const top = project([pr.x, ht, pr.z], cam); if (!foot || !top) continue;
    items.push({ depth: foot.depth, draw() {
      const hpx = foot.y - top.y; const w = Math.max(4, hpx * 0.28);
      ctx.globalAlpha = 1; ctx.fillStyle = colors.person; ctx.strokeStyle = colors.personEdge; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(foot.x - w * 0.7, foot.y); ctx.lineTo(foot.x - w, top.y + hpx * 0.2); ctx.lineTo(foot.x + w, top.y + hpx * 0.2); ctx.lineTo(foot.x + w * 0.7, foot.y); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(foot.x, top.y + hpx * 0.1, Math.max(2, hpx * 0.1), 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } });
  }
  items.sort((a, b) => b.depth - a.depth); for (const it of items) it.draw();
  ctx.globalAlpha = 1;
}
