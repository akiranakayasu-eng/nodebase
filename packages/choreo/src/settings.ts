// The app's own saved settings: the entry `app.choreo-scope` next to the graph (the base never reads it). Versioned and migrated here.
import { choreoState, setCamera, setRoom } from "./store";
import type { CameraPose, Room } from "./venue";

export const SETTINGS_VERSION = 1;
export interface ChoreoSettings { version: number; /** null = room unknown (no wall values) */ room: Room | null; cam: CameraPose }
const finite = (v: unknown, d = 0): number => (typeof v === "number" && Number.isFinite(v) ? v : d);
/** Read a saved entry of any version; unknown / broken input gives the defaults (room unknown, camera at the origin). Never throws. */
export function migrateSettings(raw: unknown): ChoreoSettings {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const r = o.room && typeof o.room === "object" ? (o.room as Record<string, unknown>) : null;
  const rx = Array.isArray(r?.x) ? (r!.x as unknown[]) : [], rz = Array.isArray(r?.z) ? (r!.z as unknown[]) : [];
  const room: Room | null = r && rx.length === 2 && rz.length === 2 && finite(rx[1]) > finite(rx[0]) && finite(rz[1]) > finite(rz[0]) ? { x: [finite(rx[0]), finite(rx[1])], z: [finite(rz[0]), finite(rz[1])], height: finite(r!.height) } : null;
  const c = o.cam && typeof o.cam === "object" ? (o.cam as Record<string, unknown>) : {}; const p = Array.isArray(c.pos) ? (c.pos as unknown[]) : [];
  return { version: SETTINGS_VERSION, room, cam: { pos: [finite(p[0]), finite(p[1]), finite(p[2])], yaw: finite(c.yaw), pitch: finite(c.pitch) } };
}
export const currentSettings = (): ChoreoSettings => { const s = choreoState(); return { version: SETTINGS_VERSION, room: s.room ?? null, cam: s.cam }; };
export function applySettings(raw: unknown): void { const s = migrateSettings(raw); setCamera(s.cam); setRoom(s.room ?? undefined); }
