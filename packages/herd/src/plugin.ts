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
  outputs: () => [bun("drive"), bun("mood"), bun("posX"), bun("posY"), bun("toward"), bun("dirX"), bun("dirY")],
  params: [pdef("count", { default: 100, min: 1 }), pdef("seed"), pdef("anchored", { max: 1 }), ...(["zor", "zoo", "zoa", "blindDeg", "speed", "turnDegS", "sensRange", "sensSpread", "attackS", "releaseS", "contagion", "friendly", "ignore"] as const).map((k) => pdef(k))],
  timeDependent: true,
  evaluate(c) {
    const P: HerdParams = { ...D, ...(c.params as unknown as Partial<HerdParams>), anchored: !!(c.params as Record<string, number>).anchored };
    const st = c.state as { herd?: Herd; key?: string };
    const key = `${P.count}|${P.seed}|${P.anchored}|${P.sensRange}|${P.sensSpread}|${P.friendly}|${P.ignore}`;
    if (!st.herd || st.key !== key) { st.herd = createHerd(P); st.key = key; }
    stepHerd(st.herd, P, c.dt, asBundle(c.inputs.viewerX), asBundle(c.inputs.viewerY));
    c.outputs.drive = Float32Array.from(st.herd.drive); c.outputs.mood = Float32Array.from(st.herd.mood);
    c.outputs.posX = Float32Array.from(st.herd.x); c.outputs.posY = Float32Array.from(st.herd.y); c.outputs.toward = Float32Array.from(st.herd.away); c.outputs.dirX = Float32Array.from(st.herd.hx); c.outputs.dirY = Float32Array.from(st.herd.hy);
  },
};
/** Four-wire drive (E, N, W, S per segment: the layout a swarm of 4-wire units takes) from per-individual mood and direction. A retreating individual bends AWAY from the viewer, an approaching one TOWARD it (toward = -1 / +1), an ignoring one stays 0. World y is up; E = +x, N = +y (the mapping to a real rig's compass is an app decision). */
export function bend4(amount: number, dirX: number, dirY: number, toward: number): [number, number, number, number] {
  const a = amount * Math.min(1, Math.abs(toward)), s = Math.sign(toward), bx = dirX * s, by = dirY * s;
  return [a * Math.max(0, bx), a * Math.max(0, by), a * Math.max(0, -bx), a * Math.max(0, -by)];
}
export const bend4Node: NodeTypeDef = {
  type: "herd.bend4",
  inputs: () => [bun("drive", Float32Array.of(0)), bun("dirX", Float32Array.of(0)), bun("dirY", Float32Array.of(0)), bun("toward", Float32Array.of(0))],
  outputs: () => [bun("drive")],
  params: [{ name: "segments", default: 1, min: 1 }],
  evaluate(c) {
    const a = asBundle(c.inputs.drive), dx = asBundle(c.inputs.dirX), dy = asBundle(c.inputs.dirY), t = asBundle(c.inputs.toward), seg = Math.max(1, Math.round(c.params.segments as number)), n = a.length, out = new Float32Array(n * seg * 4);
    for (let i = 0; i < n; i++) { const w = bend4(a[i], dx[i] ?? 0, dy[i] ?? 0, t[i] ?? 0); for (let sg = 0; sg < seg; sg++) out.set(w, (i * seg + sg) * 4); }
    c.outputs.drive = out;
  },
};
export const herdPlugin: Plugin = {
  id: "herd", version: "0.1.0", name: "Herd brain", description: "Perception-mood-action brain for herds (anchored or free individuals).", requires: ["std"],
  register(host: PluginHost) { host.registerNodeType({ ...brainNode, category: "Herd/Brain" }); host.registerNodeType({ ...bend4Node, category: "Herd/Output" }); host.registerPanel(herdViewPanel); },
};
