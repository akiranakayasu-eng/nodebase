// A "rig": fixtures defined once (position, aim, beam angle, patch), so the 3D view and the DMX / sACN output are driven by the SAME definition.
// The base knows nothing about what the fixtures are for (e.g. "four small spots around a display" is the app's own idea): the app registers the definitions.
// 器具定義: 位置・向き・ビーム角・パッチを 1 か所で定義し、3D の灯体と DMX/sACN 出力を同じ定義で動かす。何の灯体かは基盤は知らない（アプリが登録する）。
import type { StageLight, StageLook } from "./stageScene";
import type { Vec3 } from "./stage";
import { universeFrames } from "./sacnAdapter";
import type { NodeTypeDef } from "./types";

export type RigChannel = "dimmer" | "r" | "g" | "b" | "w";
export interface RigFixtureDef {
  id: string; name?: string; number?: number | string;
  /** metres in the stage's coordinates (x sideways, y up, z depth) */
  position: Vec3;
  /** a point the fixture looks at (preferred), or a direction; none = straight down */
  aim?: Vec3; direction?: Vec3;
  beamDeg?: number;
  /** sACN / DMX universe (1–63999) and the first slot (1–512) of the fixture */
  universe: number; address: number;
  /** which slot of the fixture (1 = its first) carries each channel; only the channels the fixture has */
  channels: Partial<Record<RigChannel, number>>;
  /** number of slots the fixture uses (default: the highest channel) */
  footprint?: number;
  /** opaque to the base, e.g. "spot" */
  kind?: string;
}

const rigs = new Map<string, RigFixtureDef[]>();
/** Register (or replace) a rig by id. Returns a remover. */
export function registerRig(id: string, defs: RigFixtureDef[]): () => void { rigs.set(id, defs.map((d) => ({ ...d, channels: { ...d.channels } }))); return () => { rigs.delete(id); }; }
export const getRig = (id: string): RigFixtureDef[] | undefined => rigs.get(id);

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (v: Vec3) => Math.hypot(v[0], v[1], v[2]);
/** The unit direction a fixture points in. */
export function rigDirection(d: RigFixtureDef): Vec3 {
  const v = d.aim ? sub(d.aim, d.position) : d.direction ?? [0, -1, 0]; const n = len(v);
  return n > 1e-9 ? [v[0] / n, v[1] / n, v[2] / n] : [0, -1, 0];
}
export const rigFootprint = (d: RigFixtureDef): number => d.footprint ?? Math.max(1, ...Object.values(d.channels).map((n) => Number(n) || 0));

/** The 3D view's lights for a rig (same definition as the output). */
export function rigStageLights(defs: RigFixtureDef[]): StageLight[] {
  return defs.map((d) => ({ id: d.id, position: d.position, direction: rigDirection(d), beamDeg: d.beamDeg ?? 30, ...(d.kind ? { kind: d.kind } : {}), ...(d.number !== undefined ? { number: d.number } : {}), ...(d.name ? { name: d.name } : {}) }) as StageLight);
}

/** Problems with a rig's patch: out-of-range addresses and fixtures that overlap in a universe. Empty = fine. */
export function validateRig(defs: RigFixtureDef[]): string[] {
  const errs: string[] = []; const used = new Map<string, string>();
  for (const d of defs) {
    if (!Number.isInteger(d.universe) || d.universe < 1 || d.universe > 63999) { errs.push(`${d.id}: universe ${d.universe} is out of range`); continue; }
    const fp = rigFootprint(d);
    if (!Number.isInteger(d.address) || d.address < 1 || d.address + fp - 1 > 512) { errs.push(`${d.id}: address ${d.address} (+${fp} slots) is out of range`); continue; }
    for (let s = d.address; s < d.address + fp; s++) { const k = `${d.universe}/${s}`, o = used.get(k); if (o && o !== d.id) { errs.push(`${d.id}: overlaps ${o} at universe ${d.universe} slot ${s}`); break; } used.set(k, d.id); }
  }
  return errs;
}

const to8 = (x: number) => Math.round(Math.min(1, Math.max(0, Number.isFinite(x) ? x : 0)) * 255);
/** DMX frames (512 slots per universe) for the fixtures' current looks. Fixtures with a dimmer channel get intensity there and the pure colour on r/g/b; without one the colour is scaled by intensity. Bad patches are skipped. */
export function rigFrames(defs: RigFixtureDef[], looks: Record<string, StageLook | undefined>): Map<number, Uint8Array> {
  const out = new Map<number, Uint8Array>(); const bad = new Set(validateRig(defs).map((e) => e.split(":")[0]));
  for (const d of defs) {
    if (bad.has(d.id)) continue; const l = looks[d.id]; const it = l?.intensity ?? 0, c = l?.color ?? [0, 0, 0]; // no look = dark
    let f = out.get(d.universe); if (!f) { f = new Uint8Array(512); out.set(d.universe, f); }
    const at = (ch: RigChannel, v: number) => { const o = d.channels[ch]; if (o) f![d.address - 1 + o - 1] = to8(v); };
    const hasDim = !!d.channels.dimmer; const k = hasDim ? 1 : it;
    if (hasDim) at("dimmer", it);
    at("r", c[0] * k); at("g", c[1] * k); at("b", c[2] * k); at("w", Math.min(c[0], c[1], c[2]) * k);
  }
  return out;
}

/** Hand frames to the sACN adapter — ONLY when `send` is true (default is a dry run: nothing leaves). Returns the frames either way. */
export function publishRig(defs: RigFixtureDef[], looks: Record<string, StageLook | undefined>, send = false): Map<number, Uint8Array> {
  const frames = rigFrames(defs, looks); if (send) for (const [u, f] of frames) universeFrames.set(u, f); return frames;
}

const bundle = (v: unknown, i: number): number | undefined => { if (typeof v === "number") return v; if (v instanceof Float32Array && v.length) return v.length === 1 ? v[0] : v[Math.min(i, v.length - 1)]; return undefined; };
/** The looks the node inputs describe: element i of each bundle is fixture i's value (a single value applies to all). */
export function rigLooks(defs: RigFixtureDef[], inputs: Record<string, unknown>): Record<string, StageLook> {
  const o: Record<string, StageLook> = {};
  defs.forEach((d, i) => { o[d.id] = { intensity: bundle(inputs.dimmer, i) ?? 0, color: [bundle(inputs.r, i) ?? 1, bundle(inputs.g, i) ?? 1, bundle(inputs.b, i) ?? 1] }; });
  return o;
}

/** `lighting.rig`: inputs dimmer / r / g / b (0..1; element i = fixture i), params `rig` (the registered id) and `send` (off = dry run). Output `slots` = the first universe's frame. */
export const rigNodeType: NodeTypeDef = {
  type: "lighting.rig",
  params: [{ name: "rig", default: "" }, { name: "send", default: false }],
  inputs: () => (["dimmer", "r", "g", "b"] as const).map((n) => ({ name: n, type: "bundle" as const })),
  outputs: () => [{ name: "slots", type: "slots" as const }],
  evaluate(ctx) {
    const defs = getRig(String(ctx.params.rig ?? "")) ?? [];
    ctx.state.errors = validateRig(defs);
    const frames = publishRig(defs, rigLooks(defs, ctx.inputs as Record<string, unknown>), ctx.params.send === true);
    ctx.outputs.slots = frames.values().next().value ?? new Uint8Array(512);
  },
};
