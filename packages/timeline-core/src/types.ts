// timeline-core: pure data model. No app names, no I/O, no UI. Times are seconds (float).
export type Interp = "linear" | "step";
export interface Keyframe { t: number; v: number; interp?: Interp }       // value track
export interface Flag { t: number; name: string; args?: (number | string)[] } // event track
export interface ValueTrack { id: string; kind: "value"; name: string; enabled: boolean; target: string; keys: Keyframe[] }
export interface FlagTrack { id: string; kind: "flag"; name: string; enabled: boolean; target: string; flags: Flag[] }
export type Track = ValueTrack | FlagTrack;
export type Repeat = { mode: "once" } | { mode: "loop"; count: number } | { mode: "infinite" };
/** marker = reference point (may start a loop). stop = pause playback on arrival. */
export interface Cue { id: string; t: number; name: string; type: "marker" | "stop"; repeat: Repeat }
export interface Composition { id: string; name: string; duration: number; fps: number; cues: Cue[]; tracks: Track[]; loopRange?: [number, number] }
export interface Project { schemaVersion: 1; compositions: Composition[]; queue: { enabled: boolean; loop: boolean } }
/** Output events produced while advancing. */
export type OutEvent =
  | { type: "value"; comp: string; track: string; target: string; value: number }
  | { type: "flag"; comp: string; track: string; target: string; name: string; args: (number | string)[] }
  | { type: "cue"; comp: string; cue: string; name: string; what: "reached" | "stopped" | "looped" | "loop-end" }
  | { type: "comp"; comp: string; what: "started" | "ended" | "queue-next" | "queue-restart" }
  | { type: "transport"; comp: string; what: "play" | "pause" | "stop" };
