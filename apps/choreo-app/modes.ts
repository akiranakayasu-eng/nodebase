// Choreo Scope working modes: which panels sit where. The base only switches and remembers the arrangement.
import { registerWorkspaces, type WorkspaceDef } from "../../packages/ui/src";
import { standardFourPanel, kindOf } from "../../packages/app-kit/src";

export const APP_ID = "choreo-scope";
/** The standard four panels, with the Choreo and Body input panels as further tabs of the scope area, so every panel kind of this app is in use (no kind menu). */
export const standard = (() => {
  const l = JSON.parse(JSON.stringify(standardFourPanel)) as { root: { b: { tabs: { id: string; kind: string }[] } } };
  for (const id of ["choreo", "choreo.view3d", "body", "assistant"]) { const k = kindOf(id); l.root.b.tabs.push({ id: `t-${k}`, kind: k }); }
  return l;
})();
export const modes: WorkspaceDef[] = [
  // Analyze: the takes and their space-relation traces are the main thing; the graph is a strip below.
  { id: "analyze", ja: "解析", en: "Analyze", panels: ["choreo", "choreo.view3d", "body", "assistant"], without: ["scope"], areas: { main: ["choreo"], right: ["choreo.view3d", "inspector", "body", "assistant"], left: ["library"], bottom: ["canvas"], bottomRatio: 0.35 } },
  // Graph: the usual node editor (links to lights and sound are made here).
  { id: "graph", ja: "グラフ", en: "Graph", layout: standard },
];
export const registerModes = (): void => registerWorkspaces(APP_ID, modes, { initial: "analyze" });
