// nagi の作業モード（Blender のワークスペース式）。どのパネルをどこに並べるかだけをここに持つ。基盤は中身を知らない。
// Working modes of this app: which panels sit where. The base only switches and remembers the arrangement.
// Panel kinds that do not exist yet (3D views, patch table, camera) are added here when their plugin ships; unknown kinds are not listed.
import { registerWorkspaces, activeWorkspace, type WorkspaceDef } from "../../packages/ui/src";
import { setViewInitial } from "../../packages/actuator/src";
import { standardFourPanel, kindOf } from "../../packages/app-kit/src";

/** The Unit arrangement: the base's library / canvas and, at the right, inspector over scope on top, and the bottom split in three so the design and the pictures are seen together:
 * [Structure (numbers) | Tube × SMA | Poses]  [Structure Viewer]  [Swarm (single unit, 2D)]  [Swarm 3D | Tube 3D]: the numbers, the picture of the design and the swarm views are separate panels. */
const area = (kinds: string[]) => ({ tabs: kinds.map((k) => ({ id: `t-${k}`, kind: k })), active: 0, collapsed: false });
export const unitLayout = (() => {
  const std = standardFourPanel.root as unknown as { a: { a: unknown } };
  const k = (id: string) => kindOf(id);
  return { version: 2, root: { axis: "v", ratio: 0.72, a: { axis: "h", ratio: 0.68, a: std.a.a, b: { axis: "v", ratio: 0.5, a: area(["inspector"]), b: area(["scope"]) } }, b: { axis: "h", ratio: 0.32, a: area([k("actuator.design"), k("actuator.tubesim"), k("actuator.poses")]), b: { axis: "h", ratio: 0.3, a: area([k("actuator.designview")]), b: { axis: "h", ratio: 0.5, a: area([k("actuator.view")]), b: area([k("actuator.view3d"), k("actuator.tube3d")]) } } } } };
})();

export const modes: WorkspaceDef[] = [
  // Unit: one tentacle (1/2/3 joints, 4 bearings). It is the app's standard arrangement (library, graph, inspector with Bench and learning in its tool tabs, scope).
  { id: "unit", ja: "単体", en: "Unit", layout: unitLayout },
  // Install: thousands of tentacles, placement and patch (3D / plan / patch table arrive with their panels).
  { id: "install", ja: "設置", en: "Install", areas: { main: ["actuator.view"], left: ["library"], right: ["inspector"], bottom: ["canvas"], bottomRatio: 0.38 } },
  // Show: scenes on a time axis, music / people inputs (timeline and 3D overview arrive with their panels).
  { id: "show", ja: "演出", en: "Show", panels: ["sense", "body", "show.timeline"], areas: { main: ["actuator.view"], right: ["inspector", "sense", "body"], bottom: ["show.timeline", "canvas"], bottomRatio: 0.4 } },
  // Live: real device. Output state, safety and the sim-vs-real comparison are the main thing.
  { id: "live", ja: "本番", en: "Live", panels: ["actuator.live"], areas: { main: ["actuator.live"], right: ["inspector"], bottom: ["canvas"], bottomRatio: 0.4 } },
];
export const registerModes = (appId: string): void => { setViewInitial(() => activeWorkspace() === "unit"); registerWorkspaces(appId, modes, { initial: "unit" }); };
