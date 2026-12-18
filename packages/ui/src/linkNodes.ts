// Link nodes: turn one number into another (smooth, range map, trigger, hold, quantise). Pure, no DOM, no app names; every app can use them between
// any input (a body feature, a microphone level, a timeline value) and any output (a lamp level, a mixer value, an OSC value).
import { Smoother, mapRange, quantize, Trigger, PeakHold, type Curve } from "../../analysis/src";
import type { NodeTypeDef, PortDef } from "../../core/src";

const bundle = (name: string, def?: unknown): PortDef => ({ name, type: "bundle", default: def });
const one = (v: number) => Float32Array.of(v);
const num = (v: unknown, d: number) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
const CURVES: Curve[] = ["linear", "ease-in", "ease-out", "s-curve", "exp", "log"];
/** Per-element state for a bundle input (one tracker per value). */
const per = <T>(c: { state: Record<string, unknown> }, key: string, n: number, make: () => T): T[] => { const a = (c.state[key] as T[] | undefined) ?? []; while (a.length < n) a.push(make()); a.length = n; c.state[key] = a; return a; };
const inOf = (c: { inputs: Record<string, unknown> }) => (c.inputs.in as Float32Array | undefined) ?? one(0);
const cat = "Link";

export const linkNodeTypes: NodeTypeDef[] = [
  { type: "link.smooth", category: cat, timeDependent: true, params: [{ name: "attack", default: 0.05, min: 0, max: 10, unit: "s", primary: true }, { name: "release", default: 0.3, min: 0, max: 10, unit: "s", primary: true }],
    inputs: () => [bundle("in", one(0))], outputs: () => [bundle("out")],
    help: { summary: "Smooths a jumpy value. attack = time to rise, release = time to fall (seconds, 0 = at once). Longer = calmer but later: the price is delay.", ports: { in: "value", out: "smoothed value" } },
    evaluate(c) { const x = inOf(c), s = per(c, "s", x.length, () => new Smoother()); const o = new Float32Array(x.length); for (let i = 0; i < x.length; i++) o[i] = s[i].step(x[i], c.dt, num(c.params.attack, 0.05), num(c.params.release, 0.3)); c.outputs.out = o; } },
  { type: "link.map", category: cat, params: [{ name: "inLo", default: 0, primary: true }, { name: "inHi", default: 1, primary: true }, { name: "outLo", default: 0 }, { name: "outHi", default: 1 }, { name: "curve", default: 0, min: 0, max: CURVES.length - 1 }, { name: "clamp", default: 1, min: 0, max: 1 }, { name: "invert", default: 0, min: 0, max: 1 }],
    inputs: () => [bundle("in", one(0))], outputs: () => [bundle("out")],
    help: { summary: `Maps a range to another range: in [inLo..inHi] → out [outLo..outHi]. curve ${CURVES.map((n, i) => `${i} ${n}`).join(", ")}. clamp 1 = stay inside the out range. invert 1 = flip.`, ports: { in: "value", out: "mapped value" } },
    evaluate(c) { const x = inOf(c); const o = new Float32Array(x.length); const p = { inLo: num(c.params.inLo, 0), inHi: num(c.params.inHi, 1), outLo: num(c.params.outLo, 0), outHi: num(c.params.outHi, 1), curve: CURVES[Math.round(num(c.params.curve, 0))] ?? "linear", clamp: num(c.params.clamp, 1) !== 0, invert: num(c.params.invert, 0) !== 0 }; for (let i = 0; i < x.length; i++) o[i] = mapRange(x[i], p); c.outputs.out = o; } },
  { type: "link.trigger", category: cat, timeDependent: true, params: [{ name: "on", default: 0.6, primary: true }, { name: "off", default: 0.4, primary: true }, { name: "hold", default: 0, min: 0, unit: "s" }, { name: "cooldown", default: 0, min: 0, unit: "s" }],
    inputs: () => [bundle("in", one(0))], outputs: () => [bundle("state"), bundle("rise"), bundle("fall")],
    help: { summary: "A threshold with a gap: goes on above `on`, off below `off` (so it does not flutter). hold = stay on at least this long; cooldown = wait this long before it may go on again. rise / fall are 1 for one tick.", ports: { in: "value", state: "0/1", rise: "pulse when it goes on", fall: "pulse when it goes off" } },
    evaluate(c) { const x = inOf(c), t = per(c, "t", x.length, () => new Trigger()); const st = new Float32Array(x.length), ri = new Float32Array(x.length), fa = new Float32Array(x.length); for (let i = 0; i < x.length; i++) { const r = t[i].step(x[i], c.dt, { on: num(c.params.on, 0.6), off: num(c.params.off, 0.4), hold: num(c.params.hold, 0), cooldown: num(c.params.cooldown, 0) }); st[i] = r.state ? 1 : 0; ri[i] = r.rise ? 1 : 0; fa[i] = r.fall ? 1 : 0; } c.outputs.state = st; c.outputs.rise = ri; c.outputs.fall = fa; } },
  { type: "link.hold", category: cat, timeDependent: true, params: [{ name: "hold", default: 0.5, min: 0, unit: "s", primary: true }, { name: "fall", default: 1, min: 0, unit: "/s", primary: true }],
    inputs: () => [bundle("in", one(0))], outputs: () => [bundle("out")],
    help: { summary: "Peak hold: keeps the highest value for `hold` seconds, then lets it fall by `fall` per second.", ports: { in: "value", out: "held value" } },
    evaluate(c) { const x = inOf(c), p = per(c, "p", x.length, () => new PeakHold()); const o = new Float32Array(x.length); for (let i = 0; i < x.length; i++) o[i] = p[i].step(x[i], c.dt, num(c.params.hold, 0.5), num(c.params.fall, 1)); c.outputs.out = o; } },
  { type: "link.quantize", category: cat, params: [{ name: "steps", default: 8, min: 1, max: 128, primary: true }, { name: "lo", default: 0 }, { name: "hi", default: 1 }],
    inputs: () => [bundle("in", one(0))], outputs: () => [bundle("out")],
    help: { summary: "Snaps a value to `steps` equal levels between lo and hi (e.g. 8 steps = a scale, or the beats of a bar).", ports: { in: "value", out: "snapped value" } },
    evaluate(c) { const x = inOf(c); const o = new Float32Array(x.length); for (let i = 0; i < x.length; i++) o[i] = quantize(x[i], num(c.params.steps, 8), num(c.params.lo, 0), num(c.params.hi, 1)); c.outputs.out = o; } },
];
import type { Plugin } from "../../core/src";
export const linkPlugin: Plugin = { id: "link", version: "0.1.0", name: "Link nodes", description: "Smooth, map, trigger, hold and quantise: turn one value into another.", register(host) { linkNodeTypes.forEach((n) => host.registerNodeType(n)); } };
