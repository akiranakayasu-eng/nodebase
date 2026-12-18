import { broadcast, type NodeTypeDef, type Plugin, type PluginHost } from "../../core/src";
import { defaultSmaParams, newSmaState, stepSma, type SmaState } from "./thermal";
import { jointTip } from "./joint";
import { jointTip4 } from "./bend4";
import { createSwarm, defaultUnitDef, type Swarm, type UnitDef } from "./unit";
import { packChannels4 } from "./channels";
import { legTip } from "./leg";
import { gridPositions, rippleValue } from "./layout";
import { trainPanel } from "./panels";
import { benchPanel } from "./bench";
import { mlpForward, paramCount } from "./mlp";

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

const joint4: NodeTypeDef = {
  type: "actuator.joint4",
  inputs: () => ["e", "n", "w", "s"].map((k) => bun(k, Float32Array.of(0))),
  outputs: () => [bun("tipX"), bun("tipY")],
  // maxMm: rough estimate from one video (11-20 mm, uncertainty +-30-50%), unconfirmed / 動画 1 本からの概算（未確認）
  params: [{ name: "maxMm", default: 13, min: 0, unit: "mm" }],
  evaluate(c) {
    const xs = ["e", "n", "w", "s"].map((k) => asBundle(c.inputs[k]));
    const n = Math.max(...xs.map((x) => x.length));
    const tx = new Float32Array(n), ty = new Float32Array(n), g = (x: Float32Array, i: number) => x[x.length === 1 ? 0 : i] ?? 0;
    for (let i = 0; i < n; i++) [tx[i], ty[i]] = jointTip4(g(xs[0], i), g(xs[1], i), g(xs[2], i), g(xs[3], i), c.params.maxMm as number);
    c.outputs.tipX = tx; c.outputs.tipY = ty;
  },
};

const swarmNode: NodeTypeDef = {
  type: "actuator.swarm",
  inputs: () => [bun("drive", Float32Array.of(0))],
  outputs: () => [bun("tipX"), bun("tipY"), bun("x"), bun("locked"), bun("posX"), bun("posY")],
  // One unit DEFINITION (segments, bend, thermal) shared by `count` tentacles on a grid: edit a parameter and every tentacle follows (state is kept unless the structure changes).
  // maxMm is an unconfirmed rough estimate / 曲げ量は未確認の概算
  params: [
    { name: "count", default: 1000, min: 1, unit: "本" }, { name: "cols", default: 40, min: 1 }, { name: "segments", default: 1, min: 1 },
    { name: "maxMm", default: 13, min: 0, unit: "mm" }, { name: "tauOn", default: 1, min: 0.05, unit: "s" }, { name: "tauOff", default: 1, min: 0.05, unit: "s" },
    { name: "variation", default: 0, min: 0 }, { name: "seed", default: 1, min: 0 },
  ],
  timeDependent: true,
  evaluate(c) {
    const P = c.params as Record<string, number>, count = Math.max(1, Math.round(P.count)), cols = Math.max(1, Math.round(P.cols)), rows = Math.ceil(count / cols);
    const def: UnitDef = { ...defaultUnitDef, segments: Math.max(1, Math.round(P.segments)), maxMm: P.maxMm, tauOn: P.tauOn, tauOff: P.tauOff };
    const key = `${count}|${cols}|${P.variation}|${P.seed}`;
    const st = c.state as { swarm?: Swarm; key?: string; px?: Float32Array; py?: Float32Array };
    if (!st.swarm || st.key !== key) {
      const g = gridPositions(cols, rows); st.px = g.x.slice(0, count); st.py = g.y.slice(0, count);
      st.swarm = createSwarm(Array.from({ length: count }, (_, i) => ({ unit: def.id, x: st.px![i], y: st.py![i] })), [def], { seed: P.seed, variation: P.variation }); st.key = key;
    }
    st.swarm.setDef(def); // a definition edit reaches every tentacle
    const r = st.swarm.step(asBundle(c.inputs.drive), c.dt);
    c.outputs.tipX = r.tipX; c.outputs.tipY = r.tipY; c.outputs.x = r.x; c.outputs.locked = r.locked; c.outputs.posX = st.px!; c.outputs.posY = st.py!;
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

const policy: NodeTypeDef = {
  type: "actuator.policy",
  inputs: () => [bun("obs", Float32Array.of(0))],
  outputs: () => [bun("action")],
  params: [{ name: "sizes", default: [7, 16, 3] }, { name: "weights", default: [] }],
  evaluate(c) {
    const sizes = c.params.sizes as number[];
    const w = c.params.weights as number[];
    // Untrained policy (no weights yet): output zeros instead of throwing.
    const need = paramCount(sizes);
    if (!w || w.length !== need) { c.outputs.action = new Float32Array(sizes[sizes.length - 1]); return; }
    c.outputs.action = mlpForward(sizes, w, asBundle(c.inputs.obs));
  },
};

const leg2: NodeTypeDef = {
  type: "actuator.leg2",
  inputs: () => ["j1a", "j1b", "j1c", "j2a", "j2b", "j2c"].map((n) => bun(n, Float32Array.of(0))),
  outputs: () => [bun("tipX"), bun("tipY")],
  params: [{ name: "maxMm1", default: 20, min: 0, unit: "mm" }, { name: "maxMm2", default: 20, min: 0, unit: "mm" }],
  evaluate(c) {
    const ins = ["j1a", "j1b", "j1c", "j2a", "j2b", "j2c"].map((n) => asBundle(c.inputs[n]));
    const n = Math.max(...ins.map((v) => v.length));
    const at = (k: number, i: number) => (ins[k].length === 1 ? ins[k][0] : ins[k][i]);
    const tx = new Float32Array(n), ty = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      [tx[i], ty[i]] = legTip([at(0, i), at(1, i), at(2, i)], [at(3, i), at(4, i), at(5, i)], c.params.maxMm1 as number, c.params.maxMm2 as number);
    }
    c.outputs.tipX = tx; c.outputs.tipY = ty;
  },
};

const spider8: NodeTypeDef = {
  type: "actuator.spider8",
  inputs: () => [bun("wires", new Float32Array(48)), bun("led", Float32Array.of(0))],
  outputs: () => [{ name: "slots", type: "slots" as const }, bun("tipX"), bun("tipY")],
  params: [],
  evaluate(c) {
    const w = asBundle(c.inputs.wires), led = asBundle(c.inputs.led);
    const slots = new Float32Array(64), tx = new Float32Array(8), ty = new Float32Array(8);
    const wv = (i: number) => (i < w.length ? w[i] : 0);
    for (let leg = 0; leg < 8; leg++) {
      const v = [0, 1, 2, 3, 4, 5].map((k) => wv(leg * 6 + k));
      for (let seg = 0; seg < 2; seg++) {
        const k = leg * 2 + seg;
        const l = led.length === 1 ? led[0] : led[k] ?? 0;
        const o = packChannels4(v[seg * 3], v[seg * 3 + 1], v[seg * 3 + 2], l);
        for (let j = 0; j < 4; j++) slots[k * 4 + j] = o[j];
      }
      [tx[leg], ty[leg]] = legTip([v[0] / 255, v[1] / 255, v[2] / 255], [v[3] / 255, v[4] / 255, v[5] / 255]);
    }
    c.outputs.slots = slots; c.outputs.tipX = tx; c.outputs.tipY = ty;
  },
};

const grid: NodeTypeDef = {
  type: "actuator.grid",
  inputs: () => [],
  outputs: () => [bun("x"), bun("y")],
  params: [{ name: "cols", default: 16, min: 1 }, { name: "rows", default: 16, min: 1 }],
  evaluate(c) {
    const g = gridPositions(Math.max(1, Math.floor(c.params.cols as number)), Math.max(1, Math.floor(c.params.rows as number)));
    c.outputs.x = g.x; c.outputs.y = g.y;
  },
};

const ripple: NodeTypeDef = {
  type: "actuator.ripple",
  inputs: () => [bun("x", Float32Array.of(0.5)), bun("y", Float32Array.of(0.5)), bun("cx", Float32Array.of(0.5)), bun("cy", Float32Array.of(0.5)), bun("trig", Float32Array.of(0))],
  outputs: () => [bun("drive")],
  params: [{ name: "speed", default: 0.5, min: 0, unit: "1/s" }, { name: "width", default: 0.12, min: 0.001 }, { name: "decay", default: 0.8, min: 0, unit: "1/s" }],
  timeDependent: true,
  evaluate(c) {
    const trig = asBundle(c.inputs.trig)[0] ?? 0;
    const st = c.state as { t0?: number; prev?: number };
    if (st.t0 === undefined) st.t0 = 0;
    if (trig > 0.5 && (st.prev ?? 0) <= 0.5) st.t0 = c.time;
    st.prev = trig;
    const xs = asBundle(c.inputs.x), ys = asBundle(c.inputs.y);
    const cx = asBundle(c.inputs.cx)[0] ?? 0.5, cy = asBundle(c.inputs.cy)[0] ?? 0.5;
    const n = Math.max(xs.length, ys.length);
    const age = c.time - st.t0;
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const d = Math.hypot((xs.length === 1 ? xs[0] : xs[i]) - cx, (ys.length === 1 ? ys[0] : ys[i]) - cy);
      out[i] = rippleValue(d, age, c.params.speed as number, c.params.width as number, c.params.decay as number);
    }
    c.outputs.drive = out;
  },
};

export const actuatorPlugin: Plugin = {
  id: "actuator",
  version: "0.1.0",
  name: "Soft actuator", description: "Actuator nodes, drivers and the bench / training panels.", requires: ["std"],
  register(host: PluginHost) { [sma, joint, joint4, swarmNode, pack10, policy, leg2, spider8, grid, ripple].forEach((n) => host.registerNodeType({ ...n, category: ({ "actuator.policy": "Actuator/Control", "actuator.grid": "Actuator/Patterns", "actuator.ripple": "Actuator/Patterns" } as Record<string, string>)[n.type] ?? "Actuator/Devices" })); host.registerPanel(trainPanel); host.registerPanel(benchPanel); },
};
