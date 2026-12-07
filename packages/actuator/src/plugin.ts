import { broadcast, type NodeTypeDef, type Plugin, type PluginHost } from "../../core/src";
import { defaultSmaParams, newSmaState, stepSma, type SmaState } from "./thermal";
import { jointTip } from "./joint";

const asBundle = (v: unknown): Float32Array => (v instanceof Float32Array ? v : Float32Array.of((v as number) ?? 0));
const bun = (name: string, def?: unknown) => ({ name, type: "bundle" as const, default: def });

const sma: NodeTypeDef = {
  type: "actuator.sma",
  inputs: () => [bun("drive", Float32Array.of(0))],
  outputs: () => [bun("x"), bun("ue"), bun("locked")],
  params: [],
  timeDependent: true,
  evaluate(c) {
    const d = asBundle(c.inputs.drive);
    const st = (c.state.items as SmaState[] | undefined) ?? [];
    c.state.items = st;
    while (st.length < d.length) st.push(newSmaState());
    const x = new Float32Array(d.length), ue = new Float32Array(d.length), lk = new Float32Array(d.length);
    for (let i = 0; i < d.length; i++) {
      const r = stepSma(st[i], d[i], c.dt, defaultSmaParams);
      x[i] = r.x; ue[i] = r.ue; lk[i] = r.locked ? 1 : 0;
    }
    c.outputs.x = x; c.outputs.ue = ue; c.outputs.locked = lk;
  },
};

const joint: NodeTypeDef = {
  type: "actuator.joint",
  inputs: () => [bun("a", Float32Array.of(0)), bun("b", Float32Array.of(0)), bun("c", Float32Array.of(0))],
  outputs: () => [bun("tipX"), bun("tipY")],
  params: [{ name: "maxMm", default: 20, min: 0, unit: "mm" }],
  evaluate(c) {
    const [a0, b0] = broadcast(asBundle(c.inputs.a), asBundle(c.inputs.b));
    const [a, c0] = broadcast(a0, asBundle(c.inputs.c));
    const [b, c1] = broadcast(b0, c0);
    const n = Math.max(a.length, b.length, c1.length);
    const tx = new Float32Array(n), ty = new Float32Array(n);
    for (let i = 0; i < n; i++) [tx[i], ty[i]] = jointTip(a[i], b[i], c1[i], c.params.maxMm as number);
    c.outputs.tipX = tx; c.outputs.tipY = ty;
  },
};

const pack10: NodeTypeDef = {
  type: "actuator.pack10",
  inputs: () => ["a", "b", "c", "led", "dir", "strength"].map((n) => bun(n, Float32Array.of(0))),
  outputs: () => [{ name: "slots", type: "slots" as const }],
  params: [],
  evaluate(c) {
    const names = ["a", "b", "c", "led", "dir", "strength"];
    const ins = names.map((n) => asBundle(c.inputs[n]));
    const n = Math.max(...ins.map((v) => v.length));
    const out = new Float32Array(10 * n);
    for (let i = 0; i < n; i++) {
      const v = ins.map((b) => (b.length === 1 ? b[0] : b[i]));
      // clamp to 0..255 like packChannels10 (kept inline: Float32 output)
      for (let k = 0; k < 6; k++) out[i * 10 + k] = Math.max(0, Math.min(255, Math.round(v[k])));
    }
    c.outputs.slots = out;
  },
};

export const actuatorPlugin: Plugin = {
  id: "actuator",
  version: "0.1.0",
  register(host: PluginHost) { [sma, joint, pack10].forEach((n) => host.registerNodeType(n)); },
};
