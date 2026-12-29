// nagi の作業モード（Blender のワークスペース式）。どのパネルをどこに並べるかだけをここに持つ。基盤は中身を知らない。
// Working modes of this app: which panels sit where. The base only switches and remembers the arrangement.
// Panel kinds that do not exist yet (3D views, patch table, camera) are added here when their plugin ships; unknown kinds are not listed.
import { resetWorkspace, registerWorkspaces, activeWorkspace, type WorkspaceDef } from "../../packages/ui/src";
import { setViewInitial, sessionArm, sessionGo } from "../../packages/actuator/src";
import { standardFourPanel } from "../../packages/app-kit/src";

const BUILD = ["actuator.tube3d", "actuator.tubesim", "actuator.design", "actuator.tubeview", "actuator.designview"];
export const modes: WorkspaceDef[] = [
  // Build: design ONE tentacle. Tube 3D in the middle; Tube × SMA left, Structure right, the cross-section and the picture below. (MODES.md v1.2)
  { id: "build", ja: "設計", en: "Build", hint: { ja: "1 本の触手を設計する", en: "Design one tentacle" }, panels: BUILD, without: ["canvas"], areas: { main: ["actuator.tube3d"], left: ["actuator.tubesim"], right: ["actuator.design"], bottom: ["actuator.tubeview", "actuator.designview"], leftRatio: 0.26, rightRatio: 0.26, bottomRatio: 0.36 } },
  // Motion: make one unit move: shapes and clips on the left, Tube 3D / side view in the middle, the voltage of the four wires below.
  { id: "motion", ja: "動き", en: "Motion", hint: { ja: "1 ユニットの形と動きを作る", en: "Make one unit move" }, panels: ["actuator.tube3d", "actuator.poseview", "actuator.poses", "actuator.drivegraph"], without: ["canvas"], areas: { main: ["actuator.tube3d", "actuator.poseview"], left: ["actuator.poses"], bottom: ["actuator.drivegraph"], leftRatio: 0.3, bottomRatio: 0.36 } },
  // Show: arrange many tentacles and author the show: Swarm 3D, inputs and the time axis (the node graph is a tab below).
  { id: "show", ja: "演出", en: "Show", hint: { ja: "群を並べて演出する", en: "Arrange the swarm and author the show" }, panels: ["actuator.view3d", "actuator.view", "actuator.array", "sense", "body", "show.timeline"], areas: { main: ["actuator.view3d", "actuator.view"], right: ["actuator.array", "inspector", "sense", "body"], bottom: ["show.timeline", "canvas"], rightRatio: 0.28, bottomRatio: 0.34 } },
  // Live: the real device. The swarm, the output state and safety.
  { id: "live", ja: "本番", en: "Live", hint: { ja: "本番: 出力と安全", en: "Perform: output and safety" }, panels: ["actuator.view3d", "actuator.live", "live.timeline"], without: ["canvas"], areas: { main: ["actuator.view3d"], right: ["actuator.live"], bottom: ["live.timeline"], rightRatio: 0.3, bottomRatio: 0.26 } },
  // Graph: the node graph, library, inspector and signals.
  // NOTE: the app opens in Graph for now because the shell checks (smoke, sweep, criteria …) expect the node canvas at start; switching the start to Build needs those scripts to pick the mode first.
  { id: "graph", ja: "グラフ", en: "Graph", hint: { ja: "ノードの仕組みを組む", en: "Wire the logic" }, layout: standardFourPanel },
];
/** A saved arrangement of a mode is kept only while the arrangement this app registers for that mode is unchanged: when a version changes it (a new panel, a new place), the old saved one is dropped so nobody has to press "reset layout". */
const hashOf = (x: unknown): string => { const s = JSON.stringify(x); let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };
export const registerModes = (appId: string): void => {
  setViewInitial(() => activeWorkspace() === "build" || activeWorkspace() === "motion");
  registerWorkspaces(appId, modes, { initial: "graph" });
  // Leaving Live switches ARM and Go off (session-only switches; a mode change must never leave the output armed).
  (globalThis as unknown as { addEventListener?(t: string, f: () => void): void }).addEventListener?.("nodebase:workspace", () => { if (activeWorkspace() !== "live" && (sessionArm.on || sessionGo.on)) { sessionArm.on = false; if (sessionGo.on) { sessionGo.on = false; sessionGo.onGo?.(false); } } });
  try {
    const ls = (globalThis as unknown as { localStorage?: Storage }).localStorage;
    if (ls) for (const m of modes) { const key = `${appId}.layoutHash.${m.id}`, h = hashOf(m.layout ?? m.areas ?? m.panels); if (ls.getItem(key) !== h) { resetWorkspace(m.id); ls.setItem(key, h); } }
  } catch { /* no storage: nothing saved either */ }
};
