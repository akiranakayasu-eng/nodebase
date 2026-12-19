// Scenario format "nodebase.demo/1": one scenario plays as an in-app demo and is replayed headless by CI (checks, videos). No app names here: an app only supplies scenarios and a sample project.
export const DEMO_SCHEMA = "nodebase.demo/1";
export type Depth = 1 | 2 | 3;
/** Every text is given in both languages (a missing one fails validation). */
export interface Bilingual { en: string; ja: string }
/** What to light up: a UI element by its data-testid, a graph node, or a whole panel. */
export type DemoTarget = { testid: string } | { node: string } | { panel: string };
/** A real operation: a registered tool (same registry as the chat assistant) or a UI gesture found by data-testid. */
export type DemoAction =
  | { tool: string; args?: Record<string, unknown> }
  | { ui: "click"; testid: string }
  | { ui: "type"; testid: string; text: string }
  | { ui: "key"; keys: string }
  | { ui: "drag"; testid: string; to: { testid: string } | { dx: number; dy: number } };
/** What must hold after the action (checked by CI). */
export interface DemoExpect {
  tool: string; args?: Record<string, unknown>;
  /** Where the value is in the tool's result, as a dotted path (e.g. "box.colour.0" or "items[2].v"). Without it the whole result is compared. */
  path?: string;
  equals: unknown;
}
/** Read `path` ("a.b[2].c" or "a.b.2.c") out of a tool result; undefined when it is not there. */
export function pickPath(value: unknown, path?: string): unknown {
  if (!path) return value;
  let cur: unknown = value;
  for (const k of path.replace(/\[(\d+)\]/g, ".$1").split(".").filter(Boolean)) { if (cur === null || typeof cur !== "object") return undefined; cur = (cur as Record<string, unknown>)[k]; }
  return cur;
}
/** Wait for a time, or for a number of simulation frames (frames give the same picture every run). */
export type DemoWait = { ms: number } | { frames: number };
export interface DemoStep {
  id: string; depth: Depth; say: Bilingual;
  target?: DemoTarget;
  /** "point" = only point at the target, never press (connect toggles, E-STOP release, destination pickers). Default "do". */
  mode?: "do" | "point";
  do?: DemoAction; expect?: DemoExpect; wait?: DemoWait;
  /** How long to leave the caption up, in ms. */
  hold?: number;
  /** A caption note kept on screen during the step, e.g. "Provisional values". */
  note?: Bilingual;
}
export interface DemoChapter { id: string; title: Bilingual; steps: DemoStep[]; note?: Bilingual }
/** Synthetic inputs: no microphone or camera is ever asked for. */
export type SynthDef =
  | { synth: "beat"; bpm: number; beats?: number }
  | { synth: "curve"; points: [number, number][]; loop?: boolean }
  | { synth: "path"; points: [number, number][]; loop?: boolean; period?: number };
export interface DemoScenario {
  schema: typeof DEMO_SCHEMA; id: string; title: Bilingual;
  /** A sample project the app registered as a plugin (e.g. "sample:cup-grasp"). The demo runs on a copy of it. */
  project?: string;
  chapters: DemoChapter[];
  inputs?: Record<string, SynthDef>;
  /** Targets the scenario must never act on (a `do` aimed at one fails validation). */
  forbid?: { testid: string }[];
}
export const DEPTH_NAMES: Record<Depth, Bilingual> = { 1: { en: "Overview", ja: "俯瞰" }, 2: { en: "Hands-on", ja: "触れる" }, 3: { en: "Deep dive", ja: "細かい調整" } };
