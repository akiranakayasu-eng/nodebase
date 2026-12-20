// Named steps for a value track: an app tells the base that a track's values are one of a few NAMED stages (a hand pose: fist 0, scissors 0.25, paper 0.5 …), and the Cues
// band shows and picks the names instead of bare numbers. The base knows nothing about what the stages mean; the app's plugin registers the list.
// 値トラックの「名前つきの段」: アプリが「この値は名前のある数段のどれか」を登録すると、Cues は数値でなく名前で表示・選択する。意味はアプリ側が持つ。
import type { ValueTrack } from "../../timeline-core/src";
import { tr } from "./i18n";

export interface ValueStep { value: number; ja: string; en: string }
type Match = string | ((track: ValueTrack) => boolean);
const lists: { match: Match; steps: ValueStep[] }[] = []; let ver = 0; const subs = new Set<() => void>();
/** Register the named steps of the tracks `match` selects (a string = the track's `target`, or a function of the track). The first registration that matches wins. Returns the remover. */
export function registerValueSteps(match: Match, steps: ValueStep[]): () => void {
  const e = { match, steps: [...steps] }; lists.push(e); ver++; subs.forEach((f) => f());
  return () => { const i = lists.indexOf(e); if (i >= 0) { lists.splice(i, 1); ver++; subs.forEach((f) => f()); } };
}
/** The named steps of a track, or null (an ordinary number track). */
export function stepsFor(track: { kind: string; target?: string } | undefined | null): ValueStep[] | null {
  if (!track || track.kind !== "value") return null;
  for (const e of lists) if (typeof e.match === "string" ? e.match === track.target : e.match(track as ValueTrack)) return e.steps;
  return null;
}
/** The step whose value equals `v` (within a tiny tolerance), or null. */
export const stepAt = (steps: ValueStep[], v: number): ValueStep | null => steps.find((s) => Math.abs(s.value - v) <= 1e-6 * Math.max(1, Math.abs(s.value))) ?? null;
/** What to show for a value: the step's name (in the current language) or the number. */
export const stepLabel = (steps: ValueStep[] | null, v: number, fmt: (n: number) => string): string => { const s = steps ? stepAt(steps, v) : null; return s ? tr(s.ja, s.en) : fmt(v); };
export const valueStepsVersion = (): number => ver;
export const subscribeValueSteps = (f: () => void): (() => void) => { subs.add(f); return () => { subs.delete(f); }; };
