import { broadcast, type NodeHelp, type NodeTypeDef, type Plugin, type PortDef } from "../../core/src";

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
  { type: "std.frame", label: { ja: "枠（Frame）", en: "Frame" }, params: [{ name: "label", default: "Frame" }, { name: "width", default: 320 }, { name: "height", default: 200 }, { name: "color", default: 5, min: 0, max: 7 }], inputs: () => [], outputs: () => [], evaluate: () => { /* a visual box only: groups nodes on the canvas (moves them together, can nest), does nothing at run time */ } },
  { type: "std.note", label: { ja: "説明ノード（Note）", en: "Note" }, params: [{ name: "title", default: "Note" }, { name: "text", default: "" }, { name: "textEn", default: "" }, { name: "width", default: 280 }, { name: "height", default: 160 }, { name: "collapsed", default: false }, { name: "color", default: 5, min: 0, max: 7 }], inputs: () => [], outputs: () => [], evaluate: () => { /* a written explanation only: what a node or a group of nodes does; no run-time effect */ } },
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

/** Help shown in the Inspector (description, port meanings, example graphs). */
const HELP: Record<string, NodeHelp> = {
  "std.const": { summary: "決まった数を出し続けます。length を増やすと、同じ値が並んだ束になります。 / Outputs a fixed number. A larger length gives a bundle of the same value.", ports: { out: "値 / the value" },
    examples: [{ title: "定数に定数を足す / Add two constants", nodes: [{ id: "a", type: "std.const", pos: [0, 0], params: { value: 2 } }, { id: "b", type: "std.const", pos: [0, 120], params: { value: 3 } }, { id: "sum", type: "std.add", pos: [260, 60] }], edges: [{ from: ["a", "out"], to: ["sum", "a"] }, { from: ["b", "out"], to: ["sum", "b"] }] }] },
  "std.add": { summary: "a と b を足します。長さが違うときは短い方をくり返して合わせます。 / Adds a and b. If the lengths differ the shorter one repeats.", ports: { a: "足される数 / first number", b: "足す数 / second number", out: "和 / sum" },
    examples: [{ title: "波に下駄をはかせる / Lift a wave", nodes: [{ id: "wave", type: "std.sine", pos: [0, 0] }, { id: "offset", type: "std.const", pos: [0, 140], params: { value: 1 } }, { id: "sum", type: "std.add", pos: [260, 60] }], edges: [{ from: ["wave", "out"], to: ["sum", "a"] }, { from: ["offset", "out"], to: ["sum", "b"] }] }] },
  "std.mul": { summary: "a と b を掛けます。0〜1 の値を掛けて大きさを変えるのに使います。 / Multiplies a and b. Use a 0–1 value to scale a signal.", ports: { a: "掛けられる数 / first number", b: "掛ける数 / second number", out: "積 / product" },
    examples: [{ title: "波の大きさを半分にする / Halve a wave", nodes: [{ id: "wave", type: "std.sine", pos: [0, 0] }, { id: "gain", type: "std.const", pos: [0, 140], params: { value: 0.5 } }, { id: "scaled", type: "std.mul", pos: [260, 60] }], edges: [{ from: ["wave", "out"], to: ["scaled", "a"] }, { from: ["gain", "out"], to: ["scaled", "b"] }] }] },
  "std.sine": { summary: "時間とともに -1〜1 をゆっくり行き来する波を出します。freq は 1 秒あたりの回数です。 / A wave that swings between -1 and 1 over time. freq is cycles per second.", ports: { in: "長さを決める入力（束の本数） / sets how many channels", out: "波 / the wave" },
    notes: "spread を上げると束の各チャンネルの位相がずれ、流れる動きになります。 / Raising spread shifts the phase per channel for a travelling motion.",
    examples: [{ title: "2 つの波を混ぜる / Mix two waves", nodes: [{ id: "slow", type: "std.sine", pos: [0, 0], params: { freq: 0.5 } }, { id: "fast", type: "std.sine", pos: [0, 140], params: { freq: 2 } }, { id: "t", type: "std.const", pos: [0, 280], params: { value: 0.5 } }, { id: "blend", type: "std.mix", pos: [260, 120] }], edges: [{ from: ["slow", "out"], to: ["blend", "a"] }, { from: ["fast", "out"], to: ["blend", "b"] }, { from: ["t", "out"], to: ["blend", "t"] }] }] },
  "std.clamp": { summary: "入力を min〜max の範囲に収めます。範囲より大きい値は max、小さい値は min になります。 / Limits the input to the range min–max: larger values become max, smaller ones min.", ports: { in: "入力 / input", out: "範囲に収めた値 / limited value" },
    examples: [{ title: "波を 0〜0.5 に収める / Limit a wave", nodes: [{ id: "wave", type: "std.sine", pos: [0, 0] }, { id: "lim", type: "std.clamp", pos: [260, 0], params: { min: 0, max: 0.5 } }], edges: [{ from: ["wave", "out"], to: ["lim", "in"] }] }] },
  "std.noise": { summary: "ランダムな値をゆらゆら出します。seed を変えると別の並びになり、rate が大きいほど速く変わります。 / Smoothly changing random values. A different seed gives a different sequence; a larger rate changes faster.", ports: { in: "長さを決める入力 / sets how many channels", out: "ノイズ / the noise" },
    examples: [{ title: "ノイズを 0〜1 に収める / Keep noise in 0–1", nodes: [{ id: "rnd", type: "std.noise", pos: [0, 0] }, { id: "lim", type: "std.clamp", pos: [260, 0] }], edges: [{ from: ["rnd", "out"], to: ["lim", "in"] }] }] },
  "std.delay": { summary: "入力を step フレームだけ遅らせて出します。束の各チャンネルをずらして流れる動きを作れます。 / Outputs the input delayed by step frames; useful for travelling motions across channels.", ports: { in: "入力 / input", out: "遅れた値 / delayed value" },
    examples: [{ title: "波を遅らせる / Delay a wave", nodes: [{ id: "wave", type: "std.sine", pos: [0, 0] }, { id: "late", type: "std.delay", pos: [260, 0], params: { step: 8 } }], edges: [{ from: ["wave", "out"], to: ["late", "in"] }] }] },
  "std.reroute": { summary: "線を曲げたり整理したりするための中継点です。入力をそのまま出力します。 / A relay point to tidy lines. Passes the input through unchanged.", ports: { in: "入力 / input", out: "そのままの出力 / the same value" },
    examples: [{ title: "中継して接続 / Connect through a relay", nodes: [{ id: "src", type: "std.const", pos: [0, 0], params: { value: 1 } }, { id: "via", type: "std.reroute", pos: [220, 0] }, { id: "sum", type: "std.add", pos: [440, 0] }], edges: [{ from: ["src", "out"], to: ["via", "in"] }, { from: ["via", "out"], to: ["sum", "a"] }] }] },
  "std.mix": { summary: "a から b へ、t（0〜1）の割合で混ぜます。t=0 で a、t=1 で b です。 / Blends from a to b by t (0–1): t=0 gives a, t=1 gives b.", ports: { a: "t=0 のときの値 / value at t=0", b: "t=1 のときの値 / value at t=1", t: "混ぜる割合 / blend amount", out: "混ぜた結果 / result" },
    examples: [{ title: "ゆっくり切り替える / Cross-fade", nodes: [{ id: "low", type: "std.const", pos: [0, 0], params: { value: 0 } }, { id: "high", type: "std.const", pos: [0, 140], params: { value: 10 } }, { id: "t", type: "std.sine", pos: [0, 280], params: { freq: 0.25 } }, { id: "blend", type: "std.mix", pos: [260, 120] }], edges: [{ from: ["low", "out"], to: ["blend", "a"] }, { from: ["high", "out"], to: ["blend", "b"] }, { from: ["t", "out"], to: ["blend", "t"] }] }] },
};

/** Library placement of the standard nodes. */
const CATEGORY: Record<string, { category: string; tags?: string[] }> = {
  "std.const": { category: "Input" }, "std.sine": { category: "Signal/Generators", tags: ["timing"] }, "std.noise": { category: "Signal/Generators" },
  "std.delay": { category: "Signal/Time", tags: ["timing"] }, "std.mix": { category: "Math" }, "std.clamp": { category: "Math" }, "std.reroute": { category: "Utility" }, "std.frame": { category: "Utility", tags: ["layout", "group", "comment"] }, "std.note": { category: "Utility", tags: ["comment", "memo", "description", "documentation"] },
};
export const stdPlugin: Plugin = { id: "std", version: "0.0.1", name: "Standard nodes", description: "Math, signal and utility nodes every app uses.", required: true, register(host) { nodes.forEach((n) => host.registerNodeType({ ...n, ...CATEGORY[n.type], ...(HELP[n.type] ? { help: HELP[n.type] } : {}) })); } };
