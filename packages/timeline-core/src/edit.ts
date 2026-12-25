// Editing a composition: pure functions from (composition, edit) to a new composition. Scenes (the sequence), markers / stop cues and overlay clips can be changed; the
// timeline view follows because it is resolved from these. App-neutral: a scene's `ref` is the app's own id. Nothing here reads a clock.
import type { Clip, Composition, Cue, Ease, Hill, Interp, Segment, Track } from "./types";
import { isSeqCue, resolve, moveSegment, setSegmentDuration, setSegmentHold } from "./sequence";

export type TimelineEdit =
  /** Add a scene at `index` (default: the end). `id` is made when not given. */
  | { type: "addSegment"; id?: string; ref: string; duration: number; label?: string; hold?: boolean; index?: number; color?: number }
  | { type: "removeSegment"; id: string }
  /** Change a scene: length (s), wait-for-Go, name shown, or the app's reference. */
  | { type: "segment"; id: string; duration?: number; hold?: boolean; label?: string; ref?: string; color?: number | null }
  /** Put a scene at another position (0 = first). */
  | { type: "moveSegment"; id: string; to: number }
  /** Add your own marker (or stop cue) at time t. Scene cues are made from the sequence and cannot be added or edited here. */
  | { type: "addCue"; id?: string; t: number; name?: string; kind?: "marker" | "stop"; color?: number }
  | { type: "cue"; id: string; t?: number; name?: string; kind?: "marker" | "stop"; color?: number | null }
  | { type: "removeCue"; id: string }
  /** Move / resize / rename an overlay clip (lane >= 1). */
  | { type: "clip"; id: string; start?: number; duration?: number; label?: string }
  /** A track: mute (enabled false), solo, name. */
  | { type: "track"; id: string; enabled?: boolean; solo?: boolean; name?: string; /** group name; null or "" leaves the group */ group?: string | null }
  /** Move every key (value tracks) and flag of the listed tracks by `dt` seconds as one edit (e.g. a whole group). `dt` is limited so nothing leaves 0..duration. */
  | { type: "shiftKeys"; tracks: string[]; dt: number }
  /** Keyframes of a value track. `index` counts in time order. A key added at a time that already has one replaces it. */
  | { type: "addKey"; track: string; t: number; v: number; interp?: Interp }
  | { type: "key"; track: string; index: number; t?: number; v?: number; interp?: Interp; /** easing of the segment from this key (with interp "bezier"); null clears it */ ease?: Ease | null; /** speed hills of the segment from this key (with interp "hills"); null clears them */ hills?: Hill[] | null; /** pass through this key without stopping (see Keyframe.via) */ via?: boolean }
  | { type: "removeKey"; track: string; index: number }
  /** The loop range (in, out) of the composition, or null to clear it. */
  | { type: "loop"; range: [number, number] | null }
  /** The whole composition: its length (s; only when there are no scenes — the scenes decide it otherwise) and frame rate (1–240). */
  | { type: "comp"; duration?: number; fps?: number };

const MIN = 0.001;
const num = (v: number, lo = 0) => (Number.isFinite(v) ? Math.max(lo, v) : lo);
/** A new id that is not in `used`: prefix + the next free number. */
export function newId(used: string[], prefix: string): string { let n = used.length + 1; while (used.includes(prefix + n)) n++; return prefix + n; }

export function editComposition(c: Composition, e: TimelineEdit): Composition {
  const segs = c.sequence ?? [];
  switch (e.type) {
    case "addSegment": {
      const id = e.id ?? newId(segs.map((s) => s.id), "s"); if (segs.some((s) => s.id === id)) return c;
      const s: Segment = { id, ref: e.ref, duration: num(e.duration, MIN), ...(e.hold ? { hold: true } : {}), ...(e.label ? { label: e.label } : {}), ...(e.color !== undefined ? { color: e.color } : {}) };
      const a = [...segs]; a.splice(Math.max(0, Math.min(a.length, e.index ?? a.length)), 0, s); return { ...c, sequence: a };
    }
    case "removeSegment": return segs.some((s) => s.id === e.id) ? { ...c, sequence: segs.filter((s) => s.id !== e.id), clips: c.clips?.map((k) => (k.anchor?.segment === e.id ? { ...k, start: k.start, anchor: undefined } : k)) } : c;
    case "segment": {
      let a = segs; if (e.duration !== undefined) a = setSegmentDuration(a, e.id, num(e.duration, MIN)); if (e.hold !== undefined) a = setSegmentHold(a, e.id, e.hold);
      if (e.label !== undefined || e.ref !== undefined || e.color !== undefined) a = a.map((s) => (s.id === e.id ? { ...s, ...(e.label !== undefined ? { label: e.label || undefined } : {}), ...(e.ref !== undefined ? { ref: e.ref } : {}), ...(e.color !== undefined ? { color: e.color === null ? undefined : e.color } : {}) } : s));
      return { ...c, sequence: a };
    }
    case "moveSegment": { const i = segs.findIndex((s) => s.id === e.id); return i < 0 ? c : { ...c, sequence: moveSegment(segs, i, e.to) }; }
    case "addCue": {
      const id = e.id ?? newId(c.cues.map((q) => q.id), "m"); if (c.cues.some((q) => q.id === id)) return c;
      const q: Cue = { id, t: num(e.t), name: e.name ?? `Marker ${c.cues.filter((x) => !isSeqCue(x)).length + 1}`, type: e.kind ?? "marker", repeat: { mode: "once" }, ...(e.color !== undefined ? { color: e.color } : {}) };
      return { ...c, cues: [...c.cues, q].sort((a, b) => a.t - b.t) };
    }
    case "cue": {
      if (isSeqCue({ id: e.id } as Cue)) return c;
      return { ...c, cues: c.cues.map((q) => (q.id === e.id ? { ...q, ...(e.t !== undefined ? { t: num(e.t) } : {}), ...(e.name !== undefined ? { name: e.name } : {}), ...(e.kind ? { type: e.kind } : {}), ...(e.color !== undefined ? { color: e.color === null ? undefined : e.color } : {}) } : q)).sort((a, b) => a.t - b.t) };
    }
    case "comp": return { ...c, ...(e.duration !== undefined && !segs.length && Number.isFinite(e.duration) ? { duration: num(e.duration, MIN) } : {}), ...(e.fps !== undefined && Number.isFinite(e.fps) ? { fps: Math.min(240, Math.max(1, Math.round(e.fps))) } : {}) };
    case "removeCue": return isSeqCue({ id: e.id } as Cue) ? c : { ...c, cues: c.cues.filter((q) => q.id !== e.id) };
    case "track": return { ...c, tracks: c.tracks.map((x): Track => (x.id !== e.id ? x : { ...x, ...(e.enabled !== undefined ? { enabled: e.enabled } : {}), ...(e.solo !== undefined ? { solo: e.solo || undefined } : {}), ...(e.name !== undefined ? { name: e.name } : {}), ...(e.group !== undefined ? { group: e.group || undefined } : {}) })) };
    case "shiftKeys": {
      const ts = c.tracks.filter((x) => e.tracks.includes(x.id)); const times = ts.flatMap((x) => (x.kind === "value" ? x.keys.map((k) => k.t) : x.flags.map((f) => f.t)));
      if (!times.length || !Number.isFinite(e.dt)) return c; const dt = Math.min(Math.max(e.dt, -Math.min(...times)), Math.max(0, resolve(c).duration - Math.max(...times))); if (!dt) return c;
      return { ...c, tracks: c.tracks.map((x): Track => (!e.tracks.includes(x.id) ? x : x.kind === "value" ? { ...x, keys: x.keys.map((k) => ({ ...k, t: Math.round((k.t + dt) * 1e6) / 1e6 })) } : { ...x, flags: x.flags.map((f) => ({ ...f, t: Math.round((f.t + dt) * 1e6) / 1e6 })) })) };
    }
    case "addKey": return mapKeys(c, e.track, (k) => [...k.filter((x) => Math.abs(x.t - e.t) > 1e-9), { t: num(e.t), v: e.v, ...(e.interp ? { interp: e.interp } : {}) }]);
    case "key": return mapKeys(c, e.track, (k) => { const a = [...k].sort((x, y) => x.t - y.t); const o = a[e.index]; if (!o) return k; a[e.index] = { ...o, ...(e.t !== undefined ? { t: num(e.t) } : {}), ...(e.v !== undefined ? { v: e.v } : {}), ...(e.interp ? { interp: e.interp } : {}), ...(e.ease !== undefined ? { ease: e.ease ?? undefined } : {}) }; if (a[e.index].ease === undefined) delete a[e.index].ease; if (e.hills !== undefined) { if (e.hills) a[e.index].hills = e.hills.map((h) => ({ ...h })); else delete a[e.index].hills; } if (e.via !== undefined) { if (e.via) a[e.index].via = true; else delete a[e.index].via; } return a; });
    case "removeKey": return mapKeys(c, e.track, (k) => { const a = [...k].sort((x, y) => x.t - y.t); if (!a[e.index]) return k; a.splice(e.index, 1); return a; });
    case "loop": { if (!e.range) return { ...c, loopRange: undefined }; const a = num(Math.min(...e.range)), b = num(Math.max(...e.range)); return b - a < MIN ? c : { ...c, loopRange: [a, b] }; }
    case "clip": {
      if (!c.clips?.some((k) => k.id === e.id && k.lane >= 1)) return c;
      return { ...c, clips: c.clips.map((k): Clip => (k.id !== e.id ? k : { ...k, ...(e.start !== undefined ? { start: num(e.start), anchor: undefined } : {}), ...(e.duration !== undefined ? { duration: num(e.duration, MIN) } : {}), ...(e.label !== undefined ? { label: e.label || undefined } : {}) })) };
    }
  }
}

function mapKeys(c: Composition, track: string, f: (k: import("./types").Keyframe[]) => import("./types").Keyframe[]): Composition {
  return { ...c, tracks: c.tracks.map((x): Track => (x.id === track && x.kind === "value" ? { ...x, keys: f(x.keys).sort((a, b) => a.t - b.t) } : x)) };
}
