// A take = one recording turned into feature traces (one column per person and feature), plus CSV and OSC export. No device, no UI.
import { FEATURES } from "./features";
import { frameFeatures } from "./features";
import type { Room, VenueFrame } from "./venue";

export interface Take { name: string; room?: Room; /** seconds, one per frame */ t: number[]; /** key "p<i>.<featureId>" -> one value per frame (NaN = missing) */ traces: Record<string, number[]>; /** how the data was made: "synthetic" must be shown on screen */ origin: "synthetic" | "recorded"; /** the frames the traces were made from (venue coordinates), for the 3D view */ frames: VenueFrame[] }
export function makeTake(name: string, frames: VenueFrame[], room: Room | undefined, origin: Take["origin"]): Take {
  const traces: Record<string, number[]> = {}; const t: number[] = [];
  frames.forEach((f, n) => {
    t.push(f.t); const feats = frameFeatures(f.bodies, room);
    for (const k of Object.keys(traces)) if (traces[k].length < n) while (traces[k].length < n) traces[k].push(NaN);
    feats.forEach((m, i) => { for (const d of FEATURES) { const key = `p${i}.${d.id}`; (traces[key] ??= new Array(n).fill(NaN)).push(m[d.id]); } });
    for (const k of Object.keys(traces)) while (traces[k].length < n + 1) traces[k].push(NaN);
  });
  return { name, room, t, traces, origin, frames };
}
const num = (v: number) => (Number.isFinite(v) ? String(Math.round(v * 1e4) / 1e4) : "");
export function toCsv(take: Take): string {
  const keys = Object.keys(take.traces).sort();
  return [["t", ...keys].join(","), ...take.t.map((t, n) => [num(t), ...keys.map((k) => num(take.traces[k][n]))].join(","))].join("\n") + "\n";
}
// ---- OSC 1.0 encoding of one float message (/choreo/p0/wall 1.25) ----
const pad4 = (n: number) => (n + 4) & ~3;
export function oscFloat(address: string, value: number): Uint8Array {
  const a = new TextEncoder().encode(address), tag = new TextEncoder().encode(",f");
  const out = new Uint8Array(pad4(a.length) + pad4(tag.length) + 4); out.set(a, 0); out.set(tag, pad4(a.length));
  new DataView(out.buffer).setFloat32(pad4(a.length) + pad4(tag.length), Number.isFinite(value) ? value : 0, false); return out;
}
/** One OSC message per person and feature for frame n. Missing values are not sent. */
export function oscFrame(take: Take, n: number, prefix = "/choreo"): Uint8Array[] {
  return Object.keys(take.traces).sort().filter((k) => Number.isFinite(take.traces[k][n])).map((k) => { const [p, f] = k.split("."); return oscFloat(`${prefix}/${p}/${f}`, take.traces[k][n]); });
}

import { parseBodyFrame } from "../../analysis/src";
import { toVenue, type CameraPose } from "./venue";
/** A recording (one JSON body frame per line, the depth-camera bridge's form) -> a take. `cam` places the sensor in the venue; nothing is assumed about it. */
export function takeFromJsonl(name: string, text: string, cam: CameraPose, room: Room | undefined): Take {
  const frames: VenueFrame[] = [];
  for (const line of text.split(/\r?\n/)) { if (!line.trim()) continue; const f = parseBodyFrame(line); frames.push(toVenue(f, cam)); }
  return makeTake(name, frames, room, "recorded");
}
