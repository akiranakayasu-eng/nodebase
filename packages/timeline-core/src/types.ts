// timeline-core: pure data model. No app names, no I/O, no UI. Times are seconds (float).
export type Interp = "linear" | "step" | "bezier" | "hills";
/** Cubic-bezier easing of the segment that starts at a key, CSS-style: control points (x1,y1),(x2,y2) with x in 0..1 (y may leave 0..1 = overshoot). Used when `interp` is "bezier". */
export type Ease = [number, number, number, number];
/** One bell-shaped hill of speed inside a segment (with interp "hills"): centre `at` and full `width` in segment time 0..1, relative `weight` (default 1).
 *  The progress along the segment is the running area under all hills, so it never goes back; one hill { at: 0.5, width: 1 } is the smooth 10u³−15u⁴+6u⁵ step. */
export interface Hill { at: number; width: number; weight?: number }
export interface Keyframe { t: number; v: number; interp?: Interp; /** with interp "bezier": the easing of the segment from this key to the next */ ease?: Ease; /** with interp "hills": the speed hills of the segment from this key */ hills?: Hill[];
  /** A key the value passes through without stopping: the easing of the last non-via key before it spans up to the next non-via key, and the path through the via keys is a smooth curve that never overshoots them. */ via?: boolean }       // value track
export interface Flag { t: number; name: string; args?: (number | string)[] } // event track
export interface ValueTrack { id: string; kind: "value"; name: string; enabled: boolean; /** when any track is solo, only solo tracks (that are enabled) are output */ solo?: boolean; /** Tracks with the same group name are shown together under one expandable row (e.g. one row per finger). Names only; the base knows no meaning. */ group?: string; target: string; keys: Keyframe[] }
export interface FlagTrack { id: string; kind: "flag"; name: string; enabled: boolean; solo?: boolean; group?: string; target: string; flags: Flag[] }
export type Track = ValueTrack | FlagTrack;
export type Repeat = { mode: "once" } | { mode: "loop"; count: number } | { mode: "infinite" };
/** marker = reference point (may start a loop). stop = pause playback on arrival. */
export interface Cue { id: string; t: number; name: string; type: "marker" | "stop"; repeat: Repeat; /** Colour: an index into the host palette (0–7), or none. */ color?: number }
/** Ordered "time node": one scene with a duration. The sequence is the source of truth; the timeline is a view of it. `hold` = wait for Go before this segment starts. */
export interface Segment { id: string; ref: string; duration: number; hold?: boolean; label?: string; /** Colour: an index into the host palette (0–7), or none. */ color?: number }
/** A block on the timeline. Lane 0 is the sequence itself (derived); lanes >= 1 are overlays. An overlay with `anchor` follows its segment when the sequence is reordered or resized (start = segment start + offset). */
export interface Clip { id: string; ref: string; lane: number; start: number; duration: number; label?: string; color?: number; anchor?: { segment: string; offset: number } }
export interface Composition { sequence?: Segment[]; clips?: Clip[]; id: string; name: string; duration: number; fps: number; cues: Cue[]; tracks: Track[]; loopRange?: [number, number] }
export interface Project { schemaVersion: 1; compositions: Composition[]; queue: { enabled: boolean; loop: boolean } }
/** Output events produced while advancing. */
export type OutEvent =
  | { type: "value"; comp: string; track: string; target: string; value: number }
  | { type: "flag"; comp: string; track: string; target: string; name: string; args: (number | string)[] }
  | { type: "cue"; comp: string; cue: string; name: string; what: "reached" | "stopped" | "looped" | "loop-end" }
  | { type: "comp"; comp: string; what: "started" | "ended" | "queue-next" | "queue-restart" }
  | { type: "transport"; comp: string; what: "play" | "pause" | "stop" };
