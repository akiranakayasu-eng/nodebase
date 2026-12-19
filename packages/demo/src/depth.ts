import type { DemoChapter, DemoScenario, DemoStep, Depth } from "./schema";

/** How a step plays at the chosen depth: shown with its caption, applied at once without a caption (it changes the state later steps rely on), or left out. */
export type StepPlay = "show" | "apply" | "skip";
export interface PlannedStep { chapter: DemoChapter; chapterIndex: number; step: DemoStep; play: StepPlay }
/** The play order for a depth. A step deeper than the chosen depth is skipped when it only shows something, but a step that does something (`do` without mode "point") is still applied, silently, so the next steps start from the state they expect. `overrides` picks another depth for single chapters (chapter id -> depth). */
export function planDepth(s: DemoScenario, depth: Depth, overrides: Record<string, Depth> = {}): PlannedStep[] {
  const out: PlannedStep[] = [];
  s.chapters.forEach((chapter, chapterIndex) => {
    const d = overrides[chapter.id] ?? depth;
    for (const step of chapter.steps) out.push({ chapter, chapterIndex, step, play: step.depth <= d ? "show" : step.do && step.mode !== "point" ? "apply" : "skip" });
  });
  return out;
}
/** Steps actually shown with a caption at this depth (what the progress bar and the video chapters count). */
export const shownSteps = (s: DemoScenario, depth: Depth, overrides: Record<string, Depth> = {}): PlannedStep[] => planDepth(s, depth, overrides).filter((p) => p.play === "show");
