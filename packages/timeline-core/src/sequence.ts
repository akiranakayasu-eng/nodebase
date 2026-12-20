import type { Clip, Composition, Cue, Segment } from "./types";

export const SEQ_PREFIX = "seq:";
const EPS = 1e-9;
export const isSeqCue = (c: Cue) => c.id.startsWith(SEQ_PREFIX);

/** Start time of every segment (they play back to back). */
export function segmentStarts(segs: Segment[]): number[] { let t = 0; return segs.map((s) => { const a = t; t += s.duration; return a; }); }
export const sequenceLength = (segs: Segment[]) => segs.reduce((a, s) => a + s.duration, 0);

export interface Resolved { clips: Clip[]; cues: Cue[]; duration: number }
/** Timeline view of a composition: lane-0 clips and one cue per segment (stop cue for a Go-wait), plus overlay clips with anchors resolved. */
export function resolve(comp: Composition): Resolved {
  const segs = comp.sequence ?? [], starts = segmentStarts(segs);
  const seqClips: Clip[] = segs.map((s, i) => ({ id: s.id, ref: s.ref, lane: 0, start: starts[i], duration: s.duration, label: s.label, ...(s.color !== undefined ? { color: s.color } : {}) }));
  const seqCues: Cue[] = segs.map((s, i) => ({ id: SEQ_PREFIX + s.id, t: starts[i], name: s.label ?? s.id, type: s.hold ? "stop" : "marker", repeat: { mode: "once" }, ...(s.color !== undefined ? { color: s.color } : {}) }));
  const overlays = (comp.clips ?? []).filter((c) => c.lane >= 1).map((c) => {
    if (!c.anchor) return c; const i = segs.findIndex((s) => s.id === c.anchor!.segment);
    return i < 0 ? c : { ...c, start: starts[i] + c.anchor.offset };
  });
  const own = comp.cues.filter((c) => !isSeqCue(c));
  const overlayEnd = Math.max(0, ...overlays.map((c) => c.start + c.duration));
  const duration = segs.length ? Math.max(sequenceLength(segs), overlayEnd) : comp.duration;
  return { clips: [...seqClips, ...overlays], cues: [...seqCues, ...own].sort((a, b) => a.t - b.t), duration };
}
/** A composition whose cues/duration include the sequence. The Player plays this. */
export function materialize(comp: Composition): Composition {
  if (!comp.sequence?.length) return comp;
  const r = resolve(comp); return { ...comp, cues: r.cues, duration: r.duration };
}

// ---- edits on the source sequence (pure; the timeline view follows) ----
export function moveSegment(segs: Segment[], from: number, to: number): Segment[] { const a = [...segs]; const [x] = a.splice(from, 1); if (x) a.splice(Math.max(0, Math.min(a.length, to)), 0, x); return a; }
export const setSegmentDuration = (segs: Segment[], id: string, duration: number): Segment[] => segs.map((s) => (s.id === id ? { ...s, duration: Math.max(0, duration) } : s));
export const setSegmentHold = (segs: Segment[], id: string, hold: boolean): Segment[] => segs.map((s) => (s.id === id ? { ...s, hold } : s));

/** Import direction: lane-0 clips (+ stop cues at their starts) back into a sequence. `problems` lists what a sequence cannot hold (gaps, overlaps). */
export function segmentsFromLane0(clips: Clip[], cues: Cue[]): { segments: Segment[]; problems: string[] } {
  const l0 = clips.filter((c) => c.lane === 0).sort((a, b) => a.start - b.start), problems: string[] = [], segments: Segment[] = [];
  let t = 0;
  for (const c of l0) {
    if (c.start > t + EPS) problems.push(`gap ${t}–${c.start} before ${c.id}`); else if (c.start < t - EPS) problems.push(`overlap at ${c.id}`);
    t = c.start + c.duration;
    const hold = cues.some((q) => q.type === "stop" && Math.abs(q.t - c.start) < EPS);
    segments.push({ id: c.id, ref: c.ref, duration: c.duration, ...(hold ? { hold: true } : {}), ...(c.label ? { label: c.label } : {}) });
  }
  return { segments, problems };
}
