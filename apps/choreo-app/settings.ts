// Keeps the Choreo settings in `graph.app["choreo-scope"]` of the live graph: read at start and whenever a file is opened, written when they change.
// Other apps' entries in `graph.app` are kept untouched.
import type { Graph } from "../../packages/core/src";
import { applySettings, currentSettings, subscribeChoreo } from "../../packages/choreo/src";
import { APP_ID } from "./modes";

export function bindSettings(graph: Graph): () => void {
  let last = ""; const key = (v: unknown) => JSON.stringify(v);
  const read = () => { applySettings(graph.app?.[APP_ID]); last = key(currentSettings()); };
  const write = () => { const cur = currentSettings(), k = key(cur); if (k === last) return; last = k; graph.app = { ...(graph.app ?? {}), [APP_ID]: cur }; };
  read();
  const off = subscribeChoreo(write); const onReplaced = () => read(); const w = typeof window !== "undefined" ? window : undefined; w?.addEventListener("nodebase:graph-replaced", onReplaced);
  return () => { off(); w?.removeEventListener("nodebase:graph-replaced", onReplaced); };
}
