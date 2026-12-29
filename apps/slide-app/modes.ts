// Slide Extractor working mode: steps on the left, the video in the middle, results below. The base only switches and remembers the arrangement.
import { registerWorkspaces, type WorkspaceDef } from "../../packages/ui/src";

export const APP_ID = "slide-extractor";
export const modes: WorkspaceDef[] = [
  { id: "extract", ja: "抽出", en: "Extract", panels: ["slide.steps", "slide.preview", "slide.results"], without: ["canvas", "library", "inspector", "scope"],
    areas: { main: ["slide.preview"], left: ["slide.steps"], bottom: ["slide.results"], bottomRatio: 0.4, leftRatio: 0.34 } },
];
export const registerModes = (): void => registerWorkspaces(APP_ID, modes, { initial: "extract" });
