import { broadcast, type NodeTypeDef, type Plugin, type PortDef } from "../../core/src";

const bundle = (name: string, def?: unknown): PortDef => ({ name, type: "bundle", default: def });
const one = (v: number) => Float32Array.of(v);
const out: PortDef[] = [bundle("out")];

function binary(type: string, f: (a: number, b: number) => number): NodeTypeDef {
  return { type, params: [], inputs: () => [bundle("a", one(0)), bundle("b", one(0))], outputs: () => out,
    evaluate(c) {
      const [a, b] = broadcast(c.inputs.a as Float32Array, c.inputs.b as Float32Array);
      const r = new Float32Array(a.length);
      for (let i = 0; i < r.length; i++) r[i] = f(a[i], b[i]);
      c.outputs.out = r;
    } };
}

const nodes: NodeTypeDef[] = [
  { type: "std.const", params: [{ name: "value", default: 0 }, { name: "length", default: 1 }], inputs: () => [], outputs: () => out,
    evaluate: (c) => { c.outputs.out = new Float32Array(Math.max(1, Number(c.params.length ?? 1))).fill(Number(c.params.value ?? 0)); } },
  { type: "std.frame", params: [{ name: "label", default: "Frame" }, { name: "width", default: 320 }, { name: "height", default: 200 }], inputs: () => [], outputs: () => [], evaluate: () => { /* a visual box only: groups nodes on the canvas, does nothing at run time */ } },
  { type: "std.reroute", params: [], inputs: () => [bundle("in", one(0))], outputs: () => out, evaluate: (c) => { c.outputs.out = c.inputs.in; } },
  binary("std.add", (a, b) => a + b),
  binary("std.mul", (a, b) => a * b),
  { type: "std.mix", params: [], inputs: () => [bundle("a", one(0)), bundle("b", one(1)), bundle("t", one(0))], outputs: () => out,
    evaluate(c) {
      const [a0, b0] = broadcast(c.inputs.a as Float32Array, c.inputs.b as Float32Array);
      const [a, t] = broadcast(a0, c.inputs.t as Float32Array);
      const [b, t2] = broadcast(b0, t);
      const [a2] = broadcast(a, t2);
      const r = new Float32Array(a2.length);
      for (let i = 0; i < r.length; i++) r[i] = a2[i] + (b[i] - a2[i]) * t2[i];
      c.outputs.out = r;
    } },
  { type: "std.clamp", params: [{ name: "min", default: 0 }, { name: "max", default: 1 }], inputs: () => [bundle("in", one(0))], outputs: () => out,
    evaluate(c) {
      const x = c.inputs.in as Float32Array; const lo = Number(c.params.min ?? 0); const hi = Number(c.params.max ?? 1);
      const r = new Float32Array(x.length);
      for (let i = 0; i < r.length; i++) r[i] = Math.min(hi, Math.max(lo, x[i]));
      c.outputs.out = r;
    } },
  { type: "std.sine", timeDependent: true, params: [{ name: "freq", default: 1 }, { name: "phase", default: 0 }, { name: "spread", default: 0 }],
    inputs: () => [bundle("in", one(0))], outputs: () => out,
    evaluate(c) {
      const n = (c.inputs.in as Float32Array).length; const f = Number(c.params.freq ?? 1); const ph = Number(c.params.phase ?? 0); const sp = Number(c.params.spread ?? 0);
      const r = new Float32Array(n);
      for (let i = 0; i < n; i++) r[i] = Math.sin(2 * Math.PI * (f * c.time + ph + sp * (i / n)));
      c.outputs.out = r;
    } },
  { type: "std.noise", timeDependent: true, params: [{ name: "seed", default: 0 }, { name: "rate", default: 1 }],
    inputs: () => [bundle("in", one(0))], outputs: () => out,
    evaluate(c) {
      const n = (c.inputs.in as Float32Array).length; const rate = Math.max(1e-6, Number(c.params.rate ?? 1));
      const st = c.state as { next?: number; vals?: Float32Array; seeded?: boolean };
      if (!st.vals || st.vals.length !== n) { st.vals = new Float32Array(n); st.next = 0; }
      if (st.next! <= c.time + 1e-9) {
        for (let i = 0; i < n; i++) st.vals[i] = c.rng() * 2 - 1;
        st.next = c.time + 1 / rate;
      }
      c.outputs.out = st.vals.slice();
    } },
  { type: "std.delay", timeDependent: true, params: [{ name: "step", default: 1, min: 1, max: 64 }, { name: "maxSteps", default: 256, min: 1, max: 4096 }],
    inputs: () => [bundle("in", one(0))], outputs: () => out,
    evaluate(c) {
      const x = c.inputs.in as Float32Array; const n = x.length; const step = Math.max(0, Math.floor(Number(c.params.step ?? 1)));
      const cap = Math.max(1, Math.floor(Number(c.params.maxSteps ?? 256)));
      const st = c.state as { hist?: Float32Array[] };
      const hist = (st.hist ??= []);
      hist.push(x.slice()); if (hist.length > cap + 1) hist.shift();
      const r = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const back = Math.min(i * step, hist.length - 1);
        const h = hist[hist.length - 1 - back];
        r[i] = h.length === n ? h[i] : h[0] ?? 0;
      }
      c.outputs.out = r;
    } },
];

/** Library placement of the standard nodes. */
const CATEGORY: Record<string, { category: string; tags?: string[] }> = {
  "std.const": { category: "Input" }, "std.sine": { category: "Signal/Generators", tags: ["timing"] }, "std.noise": { category: "Signal/Generators" },
  "std.delay": { category: "Signal/Time", tags: ["timing"] }, "std.mix": { category: "Math" }, "std.clamp": { category: "Math" }, "std.reroute": { category: "Utility" }, "std.frame": { category: "Utility", tags: ["layout"] },
};
export const stdPlugin: Plugin = { id: "std", version: "0.0.1", name: "Standard nodes", description: "Math, signal and utility nodes every app uses.", required: true, register(host) { nodes.forEach((n) => host.registerNodeType({ ...n, ...CATEGORY[n.type] })); } };
