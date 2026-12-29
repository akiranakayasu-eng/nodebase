// Keeps the Poses (the pose library and the clip) in `graph.app["actuator-lab"].poses` of the live graph: read at start and whenever a file is opened, written when they change.
// Other keys of this app's entry (the window layout) and other apps' entries in `graph.app` are kept untouched.
import type { Graph } from "../../packages/core/src";
import { poseSnapshot, applyPoseSnapshot } from "../../packages/actuator/src";
import { APP_ID } from "./ui-layout";

export function bindSettings(graph: Graph): () => void {
  let last = ""; const key = (v: unknown) => JSON.stringify(v);
  const read = () => { applyPoseSnapshot((graph.app?.[APP_ID] as { poses?: unknown } | undefined)?.poses); last = key(poseSnapshot()); };
  const write = () => { const cur = poseSnapshot(), k = key(cur); if (k === last) return; last = k; graph.app = { ...(graph.app ?? {}), [APP_ID]: { ...((graph.app?.[APP_ID] as object) ?? {}), poses: cur } }; };
  read();
  const w = typeof window !== "undefined" ? window : undefined, onReplaced = () => read(); w?.addEventListener("nodebase:graph-replaced", onReplaced);
  const timer = setInterval(write, 400); // the panel edits plain session state; a short poll keeps the file in step without a hook in every field
  return () => { clearInterval(timer); w?.removeEventListener("nodebase:graph-replaced", onReplaced); };
}
