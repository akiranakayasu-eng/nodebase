// Herd Studio working modes. Which panels sit where is held here; the base only switches and remembers the arrangement.
import { registerWorkspaces, type WorkspaceDef } from "../../packages/ui/src";
import { standardFourPanel } from "../../packages/app-kit/src";

export const APP_ID = "herd-studio";
export const modes: WorkspaceDef[] = [
  // Brain: edit the perception -> mood -> action graph (the app's standard arrangement: library, graph, inspector, scope).
  { id: "brain", ja: "脳", en: "Brain", layout: standardFourPanel },
  // Observe: watch the herd and move the viewer by dragging on the plot.
  { id: "observe", ja: "観察", en: "Observe", panels: ["herd.view", "assistant"], areas: { main: ["herd.view"], right: ["inspector", "assistant"], bottom: ["canvas"], bottomRatio: 0.38 } },
];
export const registerModes = (): void => registerWorkspaces(APP_ID, modes, { initial: "brain" });
