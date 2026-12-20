import type { NodeTypeDef, Plugin, PluginHost } from "../../core/src";
import { herdViewPanel } from "./view";
import { createHerd, defaultHerdParams, stepHerd, type Herd, type HerdParams } from "./model";
const bun = (name: string, def?: unknown) => ({ name, type: "bundle" as const, default: def });
const asBundle = (v: unknown): Float32Array => (v instanceof Float32Array ? v : Float32Array.of((v as number) ?? 0));
const D = defaultHerdParams();
const pdef = (name: keyof HerdParams, extra: Record<string, unknown> = {}) => ({ name, default: D[name] as number, min: 0, ...extra });

/** herd.brain: perception -> mood -> action for N individuals. Inputs: viewer positions (world 0..1). Outputs: drive (0..1 per individual; feed any actuator/light/particle node), positions, mood. */
export const brainNode: NodeTypeDef = {
  type: "herd.brain",
  inputs: () => [bun("viewerX", Float32Array.of()), bun("viewerY", Float32Array.of())],
  outputs: () => [bun("drive"), bun("mood"), bun("posX"), bun("posY"), bun("toward")],
  params: [pdef("count", { default: 100, min: 1 }), pdef("seed"), pdef("anchored", { max: 1 }), ...(["zor", "zoo", "zoa", "blindDeg", "speed", "turnDegS", "sensRange", "sensSpread", "attackS", "releaseS", "contagion", "friendly", "ignore"] as const).map((k) => pdef(k))],
  timeDependent: true,
  evaluate(c) {
    const P: HerdParams = { ...D, ...(c.params as unknown as Partial<HerdParams>), anchored: !!(c.params as Record<string, number>).anchored };
    const st = c.state as { herd?: Herd; key?: string };
    const key = `${P.count}|${P.seed}|${P.anchored}|${P.sensRange}|${P.sensSpread}|${P.friendly}|${P.ignore}`;
    if (!st.herd || st.key !== key) { st.herd = createHerd(P); st.key = key; }
    stepHerd(st.herd, P, c.dt, asBundle(c.inputs.viewerX), asBundle(c.inputs.viewerY));
    c.outputs.drive = Float32Array.from(st.herd.drive); c.outputs.mood = Float32Array.from(st.herd.mood);
    c.outputs.posX = Float32Array.from(st.herd.x); c.outputs.posY = Float32Array.from(st.herd.y); c.outputs.toward = Float32Array.from(st.herd.away);
  },
};
export const herdPlugin: Plugin = {
  id: "herd", version: "0.1.0", name: "Herd brain", description: "Perception-mood-action brain for herds (anchored or free individuals).", requires: ["std"],
  register(host: PluginHost) { host.registerNodeType({ ...brainNode, category: "Herd/Brain" }); host.registerPanel(herdViewPanel); },
};
