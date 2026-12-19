// Editing a composition: pure functions from (composition, edit) to a new composition. Scenes (the sequence), markers / stop cues and overlay clips can be changed; the
// timeline view follows because it is resolved from these. App-neutral: a scene's `ref` is the app's own id. Nothing here reads a clock.
import type { Clip, Composition, Cue, Segment } from "./types";
import { isSeqCue, moveSegment, setSegmentDuration, setSegmentHold } from "./sequence";

export type TimelineEdit =
  /** Add a scene at `index` (default: the end). `id` is made when not given. */
  | { type: "addSegment"; id?: string; ref: string; duration: number; label?: string; hold?: boolean; index?: number }
  | { type: "removeSegment"; id: string }
  /** Change a scene: length (s), wait-for-Go, name shown, or the app's reference. */
  | { type: "segment"; id: string; duration?: number; hold?: boolean; label?: string; ref?: string }
  /** Put a scene at another position (0 = first). */
  | { type: "moveSegment"; id: string; to: number }
  /** Add your own marker (or stop cue) at time t. Scene cues are made from the sequence and cannot be added or edited here. */
  | { type: "addCue"; id?: string; t: number; name?: string; kind?: "marker" | "stop" }
  | { type: "cue"; id: string; t?: number; name?: string; kind?: "marker" | "stop" }
  | { type: "removeCue"; id: string }
  /** Move / resize / rename an overlay clip (lane >= 1). */
  | { type: "clip"; id: string; start?: number; duration?: number; label?: string };

const MIN = 0.001;
const num = (v: number, lo = 0) => (Number.isFinite(v) ? Math.max(lo, v) : lo);
/** A new id that is not in `used`: prefix + the next free number. */
export function newId(used: string[], prefix: string): string { let n = used.length + 1; while (used.includes(prefix + n)) n++; return prefix + n; }

export function editComposition(c: Composition, e: TimelineEdit): Composition {
  const segs = c.sequence ?? [];
  switch (e.type) {
    case "addSegment": {
      const id = e.id ?? newId(segs.map((s) => s.id), "s"); if (segs.some((s) => s.id === id)) return c;
      const s: Segment = { id, ref: e.ref, duration: num(e.duration, MIN), ...(e.hold ? { hold: true } : {}), ...(e.label ? { label: e.label } : {}) };
      const a = [...segs]; a.splice(Math.max(0, Math.min(a.length, e.index ?? a.length)), 0, s); return { ...c, sequence: a };
    }
    case "removeSegment": return segs.some((s) => s.id === e.id) ? { ...c, sequence: segs.filter((s) => s.id !== e.id), clips: c.clips?.map((k) => (k.anchor?.segment === e.id ? { ...k, start: k.start, anchor: undefined } : k)) } : c;
    case "segment": {
      let a = segs; if (e.duration !== undefined) a = setSegmentDuration(a, e.id, num(e.duration, MIN)); if (e.hold !== undefined) a = setSegmentHold(a, e.id, e.hold);
      if (e.label !== undefined || e.ref !== undefined) a = a.map((s) => (s.id === e.id ? { ...s, ...(e.label !== undefined ? { label: e.label || undefined } : {}), ...(e.ref !== undefined ? { ref: e.ref } : {}) } : s));
      return { ...c, sequence: a };
    }
    case "moveSegment": { const i = segs.findIndex((s) => s.id === e.id); return i < 0 ? c : { ...c, sequence: moveSegment(segs, i, e.to) }; }
    case "addCue": {
      const id = e.id ?? newId(c.cues.map((q) => q.id), "m"); if (c.cues.some((q) => q.id === id)) return c;
      const q: Cue = { id, t: num(e.t), name: e.name ?? `Marker ${c.cues.filter((x) => !isSeqCue(x)).length + 1}`, type: e.kind ?? "marker", repeat: { mode: "once" } };
      return { ...c, cues: [...c.cues, q].sort((a, b) => a.t - b.t) };
    }
    case "cue": {
      if (isSeqCue({ id: e.id } as Cue)) return c;
      return { ...c, cues: c.cues.map((q) => (q.id === e.id ? { ...q, ...(e.t !== undefined ? { t: num(e.t) } : {}), ...(e.name !== undefined ? { name: e.name } : {}), ...(e.kind ? { type: e.kind } : {}) } : q)).sort((a, b) => a.t - b.t) };
    }
    case "removeCue": return isSeqCue({ id: e.id } as Cue) ? c : { ...c, cues: c.cues.filter((q) => q.id !== e.id) };
    case "clip": {
      if (!c.clips?.some((k) => k.id === e.id && k.lane >= 1)) return c;
      return { ...c, clips: c.clips.map((k): Clip => (k.id !== e.id ? k : { ...k, ...(e.start !== undefined ? { start: num(e.start), anchor: undefined } : {}), ...(e.duration !== undefined ? { duration: num(e.duration, MIN) } : {}), ...(e.label !== undefined ? { label: e.label || undefined } : {}) })) };
    }
  }
}
