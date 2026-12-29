// nagi の作業モード（Blender のワークスペース式）。どのパネルをどこに並べるかだけをここに持つ。基盤は中身を知らない。
// Working modes of this app: which panels sit where. The base only switches and remembers the arrangement.
// Panel kinds that do not exist yet (3D views, patch table, camera) are added here when their plugin ships; unknown kinds are not listed.
import { resetWorkspace, registerWorkspaces, activeWorkspace, type WorkspaceDef } from "../../packages/ui/src";
import { setViewInitial } from "../../packages/actuator/src";
import { standardFourPanel, kindOf } from "../../packages/app-kit/src";

/** Single (one joint): the standard four panels, with what one joint needs as further tabs of the scope area: Structure numbers and picture, Tube × SMA and its picture, the single-unit Swarm view and the Voltage graph. The many-unit panels are in the other modes. The node canvas keeps its size and the scope its width here (the app's smoke and size checks look at this arrangement). */
export const unitLayout = (() => {
  const l = JSON.parse(JSON.stringify(standardFourPanel)) as { root: { b: { tabs: { id: string; kind: string }[] } } };
  for (const id of ["actuator.design", "actuator.designview", "actuator.tubesim", "actuator.tubeview", "actuator.view", "actuator.tube3d", "actuator.drivegraph"]) { const k = kindOf(id); l.root.b.tabs.push({ id: `t-${k}`, kind: k }); }
  return l;
})();

const area = (kinds: string[]) => ({ tabs: kinds.map((k) => ({ id: `t-${k}`, kind: k })), active: 0, collapsed: false });
/** The Chain arrangement (2–3 segments in series): the numbers, the picture of the design, the single unit and the 3D swarm side by side in the big row, the node graph below.
 * [Structure | Tube × SMA | Poses]  [Structure Viewer | Tube Viewer | Poses Viewer]  [Swarm (single unit, 2D)]  [Swarm 3D | Tube 3D]   over   [library | canvas | inspector, scope] */
export const chainLayout = (() => {
  const k = (id: string) => kindOf(id);
  const std = standardFourPanel.root as unknown as { a: { a: unknown } };
  return { version: 2, root: { axis: "v", ratio: 0.64, a: { axis: "h", ratio: 0.32, a: area([k("actuator.poses"), k("actuator.design")]), b: { axis: "h", ratio: 0.3, a: area([k("actuator.poseview"), k("actuator.designview")]), b: { axis: "h", ratio: 0.5, a: { axis: "v", ratio: 0.62, a: area([k("actuator.view")]), b: area([k("actuator.drivegraph")]) }, b: area([k("actuator.view3d"), k("actuator.tube3d")]) } } }, b: { axis: "h", ratio: 0.8, a: std.a.a, b: area(["inspector", "scope"]) } } };
})();

export const modes: WorkspaceDef[] = [
  // Single: ONE joint (one wire set): its numbers and picture, Tube × SMA, the single-unit view and the voltage graph. The app's standard arrangement (library, graph, inspector, scope).
  { id: "unit", ja: "単体", en: "Single", layout: unitLayout },
  // Chain: a unit of 2–3 segments in series: poses and clips, the picture, the single unit, Swarm 3D and Tube 3D side by side (the node graph is the small row below).
  { id: "chain", ja: "ユニット", en: "Chain", panels: ["actuator.poses", "actuator.poseview", "actuator.view3d", "actuator.tube3d"], layout: chainLayout },
  // Install & Show: thousands of tentacles (Swarm 3D with its shape buttons), the scenes on a time axis, music / people inputs.
  { id: "install", ja: "設置と演出", en: "Install & Show", panels: ["sense", "body", "show.timeline", "actuator.view3d"], areas: { main: ["actuator.view3d", "actuator.view"], left: ["library"], right: ["inspector", "sense", "body"], bottom: ["show.timeline", "canvas"], bottomRatio: 0.4 } },
  // Live: real device. Output state, safety and the sim-vs-real comparison are the main thing.
  { id: "live", ja: "本番", en: "Live", panels: ["actuator.live"], areas: { main: ["actuator.live"], right: ["inspector"], bottom: ["canvas"], bottomRatio: 0.4 } },
];
/** A saved arrangement of a mode is kept only while the arrangement this app registers for that mode is unchanged: when a version changes it (a new panel, a new place), the old saved one is dropped so nobody has to press "reset layout". */
const hashOf = (x: unknown): string => { const s = JSON.stringify(x); let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };
export const registerModes = (appId: string): void => {
  setViewInitial(() => activeWorkspace() === "unit" || activeWorkspace() === "chain");
  registerWorkspaces(appId, modes, { initial: "unit" });
  try {
    const ls = (globalThis as unknown as { localStorage?: Storage }).localStorage;
    if (ls) for (const m of modes) { const key = `${appId}.layoutHash.${m.id}`, h = hashOf(m.layout ?? m.areas ?? m.panels); if (ls.getItem(key) !== h) { resetWorkspace(m.id); ls.setItem(key, h); } }
  } catch { /* no storage: nothing saved either */ }
};
