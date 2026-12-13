import type { NodeTypeDef, PortDef } from "../../core/src";

const bundle = (name: string): PortDef => ({ name, type: "bundle" });
const fill = (n: number, f: (i: number) => number) => { const r = new Float32Array(Math.max(1, Math.floor(n))); for (let i = 0; i < r.length; i++) r[i] = f(i); return r; };

/** Dummy sources and debug sinks used by the test app. */
export const dummyNodes: NodeTypeDef[] = [
  { type: "dummy.param", inputs: () => [], outputs: () => [bundle("out")], params: [{ name: "value", default: 0.5, min: 0, max: 1 }, { name: "length", default: 1, min: 1, max: 4096 }],
    evaluate: (c) => { c.outputs.out = fill(Number(c.params.length ?? 1), () => Number(c.params.value ?? 0)); } },
  { type: "dummy.lfo", timeDependent: true, inputs: () => [], outputs: () => [bundle("out")],
    params: [{ name: "freq", default: 0.5, unit: "Hz", group: "Wave" }, { name: "amp", default: 1, group: "Wave" }, { name: "offset", default: 0, group: "Wave" }, { name: "length", default: 8, group: "Output" }, { name: "spread", default: 1, group: "Output" }],
    evaluate: (c) => { const n = Math.max(1, Math.floor(Number(c.params.length ?? 8))); const f = Number(c.params.freq ?? 0.5), a = Number(c.params.amp ?? 1), o = Number(c.params.offset ?? 0), sp = Number(c.params.spread ?? 1);
      c.outputs.out = fill(n, (i) => o + a * Math.sin(2 * Math.PI * (f * c.time + sp * (i / n)))); } },
  { type: "dummy.counter", timeDependent: true, inputs: () => [], outputs: () => [bundle("out")], params: [{ name: "modulo", default: 100 }, { name: "running", default: true }],
    evaluate: (c) => { const s = c.state as { n?: number }; if (c.params.running === false) { c.outputs.out = Float32Array.of(s.n ?? 0); return; } s.n = ((s.n ?? -1) + 1) % Math.max(1, Number(c.params.modulo ?? 100)); c.outputs.out = Float32Array.of(s.n); } },
  { type: "dummy.steps", timeDependent: true, inputs: () => [], outputs: () => [bundle("out")], params: [{ name: "pattern", default: "0,1,0.5,0.25" }, { name: "rate", default: 2, unit: "Hz" }],
    evaluate: (c) => { const v = String(c.params.pattern ?? "0").split(",").map(Number).filter(Number.isFinite); const k = v.length ? v : [0];
      c.outputs.out = Float32Array.of(k[Math.floor(c.time * Number(c.params.rate ?? 2)) % k.length]); } },
  { type: "debug.probe", inputs: () => [bundle("in")], outputs: () => [bundle("out"), bundle("min"), bundle("max"), bundle("mean"), bundle("length")], params: [],
    evaluate: (c) => { const x = (c.inputs.in as Float32Array | undefined) ?? new Float32Array(1); let mn = Infinity, mx = -Infinity, sum = 0;
      for (const v of x) { if (v < mn) mn = v; if (v > mx) mx = v; sum += v; }
      c.outputs.out = x; c.outputs.min = Float32Array.of(mn); c.outputs.max = Float32Array.of(mx); c.outputs.mean = Float32Array.of(sum / Math.max(1, x.length)); c.outputs.length = Float32Array.of(x.length); } },
];
