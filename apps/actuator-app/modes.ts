// nagi の作業モード（Blender のワークスペース式）。どのパネルをどこに並べるかだけをここに持つ。基盤は中身を知らない。
// Working modes of this app: which panels sit where. The base only switches and remembers the arrangement.
// Panel kinds that do not exist yet (3D views, patch table, camera) are added here when their plugin ships; unknown kinds are not listed.
import { resetWorkspace, registerWorkspaces, activeWorkspace, type WorkspaceDef } from "../../packages/ui/src";
import { setViewInitial } from "../../packages/actuator/src";
import { standardFourPanel, kindOf } from "../../packages/app-kit/src";

/** The standard four panels, with the Swarm views, the Structure panels, Tube × SMA, Tube 3D and Poses as further tabs of the scope area, so every panel kind of this app is in use in the default arrangement (no kind menu). The node canvas keeps its size and the scope its width here (the app's smoke and size checks look at this arrangement). */
export const unitLayout = (() => {
  const l = JSON.parse(JSON.stringify(standardFourPanel)) as { root: { b: { tabs: { id: string; kind: string }[] } } };
  for (const id of ["actuator.view", "actuator.view3d", "actuator.design", "actuator.designview", "actuator.tubeview", "actuator.tubesim", "actuator.tube3d", "actuator.poses", "actuator.poseview", "actuator.drivegraph"]) { const k = kindOf(id); l.root.b.tabs.push({ id: `t-${k}`, kind: k }); }
  return l;
})();

const area = (kinds: string[]) => ({ tabs: kinds.map((k) => ({ id: `t-${k}`, kind: k })), active: 0, collapsed: false });
/** The Design arrangement: the numbers, the picture of the design, the single unit and the 3D swarm side by side in the big row, the node graph below.
 * [Structure | Tube × SMA | Poses]  [Structure Viewer | Tube Viewer | Poses Viewer]  [Swarm (single unit, 2D)]  [Swarm 3D | Tube 3D]   over   [library | canvas | inspector, scope] */
export const designLayout = (() => {
  const k = (id: string) => kindOf(id);
  const std = standardFourPanel.root as unknown as { a: { a: unknown } };
  return { version: 2, root: { axis: "v", ratio: 0.64, a: { axis: "h", ratio: 0.32, a: area([k("actuator.design"), k("actuator.tubesim"), k("actuator.poses")]), b: { axis: "h", ratio: 0.3, a: area([k("actuator.designview"), k("actuator.tubeview"), k("actuator.poseview")]), b: { axis: "h", ratio: 0.5, a: { axis: "v", ratio: 0.62, a: area([k("actuator.view")]), b: area([k("actuator.drivegraph")]) }, b: area([k("actuator.view3d"), k("actuator.tube3d")]) } } }, b: { axis: "h", ratio: 0.8, a: std.a.a, b: area(["inspector", "scope"]) } } };
})();

export const modes: WorkspaceDef[] = [
  // Unit: one tentacle (1/2/3 joints, 4 bearings). It is the app's standard arrangement (library, graph, inspector with Bench and learning in its tool tabs, scope).
  { id: "unit", ja: "単体", en: "Unit", layout: unitLayout },
  // Design: the unit's numbers, picture and the swarm in 2D and 3D at the same time (the node graph is the small row below).
  { id: "design", ja: "設計", en: "Design", layout: designLayout },
  // Install: thousands of tentacles, placement and patch (3D / plan / patch table arrive with their panels).
  { id: "install", ja: "設置", en: "Install", areas: { main: ["actuator.view"], left: ["library"], right: ["inspector"], bottom: ["canvas"], bottomRatio: 0.38 } },
  // Show: scenes on a time axis, music / people inputs (timeline and 3D overview arrive with their panels).
  { id: "show", ja: "演出", en: "Show", panels: ["sense", "body", "show.timeline"], areas: { main: ["actuator.view"], right: ["inspector", "sense", "body"], bottom: ["show.timeline", "canvas"], bottomRatio: 0.4 } },
  // Live: real device. Output state, safety and the sim-vs-real comparison are the main thing.
  { id: "live", ja: "本番", en: "Live", panels: ["actuator.live"], areas: { main: ["actuator.live"], right: ["inspector"], bottom: ["canvas"], bottomRatio: 0.4 } },
];
/** A saved arrangement of a mode is kept only while the arrangement this app registers for that mode is unchanged: when a version changes it (a new panel, a new place), the old saved one is dropped so nobody has to press "reset layout". */
const hashOf = (x: unknown): string => { const s = JSON.stringify(x); let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };
export const registerModes = (appId: string): void => {
  setViewInitial(() => activeWorkspace() === "unit" || activeWorkspace() === "design");
  registerWorkspaces(appId, modes, { initial: "unit" });
  try {
    const ls = (globalThis as unknown as { localStorage?: Storage }).localStorage;
    if (ls) for (const m of modes) { const key = `${appId}.layoutHash.${m.id}`, h = hashOf(m.layout ?? m.areas ?? m.panels); if (ls.getItem(key) !== h) { resetWorkspace(m.id); ls.setItem(key, h); } }
  } catch { /* no storage: nothing saved either */ }
};
