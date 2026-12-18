// nagi の作業モード（Blender のワークスペース式）。どのパネルをどこに並べるかだけをここに持つ。基盤は中身を知らない。
// Working modes of this app: which panels sit where. The base only switches and remembers the arrangement.
// Panel kinds that do not exist yet (3D views, patch table, camera) are added here when their plugin ships; unknown kinds are not listed.
import { registerWorkspaces, type WorkspaceDef } from "../../packages/ui/src";
import { standardFourPanel } from "../../packages/app-kit/src";

export const modes: WorkspaceDef[] = [
  // Unit: one tentacle (1/2/3 joints, 4 bearings). It is the app's standard arrangement (library, graph, inspector with Bench and learning in its tool tabs, scope).
  { id: "unit", ja: "単体", en: "Unit", layout: standardFourPanel },
  // Install: thousands of tentacles, placement and patch (3D / plan / patch table arrive with their panels).
  { id: "install", ja: "設置", en: "Install", areas: { main: ["actuator.view"], left: ["library"], right: ["inspector"], bottom: ["canvas"], bottomRatio: 0.38 } },
  // Show: scenes on a time axis, music / people inputs (timeline and 3D overview arrive with their panels).
  { id: "show", ja: "演出", en: "Show", areas: { main: ["actuator.view"], right: ["inspector"], bottom: ["canvas"], bottomRatio: 0.4 } },
  // Live: real device. Output state, safety and the sim-vs-real comparison are the main thing.
  { id: "live", ja: "本番", en: "Live", areas: { main: ["scope"], right: ["inspector"], bottom: ["actuator.bench"], bottomRatio: 0.34 } },
];
export const registerModes = (appId: string): void => registerWorkspaces(appId, modes, { initial: "unit" });
