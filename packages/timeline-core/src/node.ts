import type { NodeTypeDef, Plugin } from "../../core/src";
import { sampleValue } from "./engine";
import type { Player } from "./engine";
import type { Composition, ValueTrack } from "./types";

/** The value track named `target` (or the first value track when `target` is empty) of a composition. */
export function findValueTrack(c: Composition, target: string): ValueTrack | undefined {
  const vt = c.tracks.filter((t): t is ValueTrack => t.kind === "value" && t.enabled !== false);
  return target ? vt.find((t) => t.target === target || t.name === target || t.id === target) : vt[0];
}
/**
 * A plugin with one node, `timeline.value`: its output is the value of a value track at the player's current time (so a scene or a level can be driven by the timeline).
 * Params: `comp` (composition id; empty = the one playing / selected), `track` (the track's target name; empty = the first value track). Output `out` is a one-element bundle.
 * `getPlayer` is the app's: the base does not know where the app keeps its timeline.
 */
export function timelineValuePlugin(getPlayer: () => Player | undefined, o: { id?: string } = {}): Plugin {
  const node: NodeTypeDef = {
    type: "timeline.value", category: "Timeline", timeDependent: true,
    params: [{ name: "comp", default: "" }, { name: "track", default: "" }],
    inputs: () => [], outputs: () => [{ name: "out", type: "bundle" }],
    evaluate(c) {
      const p = getPlayer(); let v = 0;
      if (p) { try { const id = String(c.params.comp ?? "") || p.state.current; const comp = p.comp(id); const tr = findValueTrack(comp, String(c.params.track ?? "")); const s = tr ? sampleValue(tr, p.state.comps[id]?.time ?? 0) : undefined; if (s !== undefined) v = s; } catch { /* no such composition: 0 */ } }
      c.outputs.out = Float32Array.of(v);
    },
  };
  return { id: o.id ?? "nodebase.timeline", version: "0.1.0", name: "Timeline", description: "A node that reads a value track of the timeline at the playhead.", register(host) { host.registerNodeType(node); } };
}
