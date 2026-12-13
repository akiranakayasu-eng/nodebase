import { sampleTrack } from "./tracks";
import { convert, typeConversions } from "./types";
import type { EdgeData, Graph, NodeData } from "./graph";
import type { Registry, EvalCtx } from "./registry";

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface EngineOpts { dt: number; seed: number }

/** Reserved param key: true = the node is muted (bypassed). Stored in params so it saves, undoes and re-evaluates like any value. */
export const MUTE_KEY = "$mute";
export function createEngine(graph: Graph, registry: Registry, opts: EngineOpts) {
  let time = 0;
  let rng = mulberry32(opts.seed);
  const nodes = new Map(graph.nodes.map((n) => [n.id, n]));
  const order = topo(graph);
  const outputs = new Map<string, Record<string, unknown>>();
  const states = new Map<string, Record<string, unknown>>();
  const dirty = new Set<string>(order); // first tick evaluates everything
  const evalCount = new Map<string, number>();
  const errors = new Map<string, string>(); // node id -> last evaluate() error (the node keeps its previous output)
  // adjacency built once (was an O(edges) scan per node per tick)
  const incoming = new Map<string, EdgeData[]>(); const outgoing = new Map<string, EdgeData[]>();
  for (const e of graph.edges) { (incoming.get(e.to[0]) ?? incoming.set(e.to[0], []).get(e.to[0])!).push(e); (outgoing.get(e.from[0]) ?? outgoing.set(e.from[0], []).get(e.from[0])!).push(e); }
  const timeDependent = new Set<string>();
  for (const id of order) {
    const def = registry.nodeTypes.get(nodes.get(id)!.type);
    if (def?.timeDependent) timeDependent.add(id);
  }

  function tick() {
    for (const id of order) { // automation: keyed params follow the (virtual) time
      const n = nodes.get(id)!; if (!n.tracks) continue;
      for (const [k, keys] of Object.entries(n.tracks)) { const v = sampleTrack(keys, time); if (v !== undefined && n.params[k] !== v) { n.params[k] = v; dirty.add(id); } }
    }
    for (const id of order) {
      const n = nodes.get(id)!;
      const def = registry.nodeTypes.get(n.type);
      if (!def) continue; // missing node: kept, not evaluated
      if (timeDependent.has(id)) dirty.add(id);
      if (!dirty.has(id)) continue;
      const inputs: Record<string, unknown> = {};
      const params = withDefaults(def.params, n.params); // missing params fall back to the node type's defaults
      for (const p of def.inputs(params)) if (p.default !== undefined) inputs[p.name] = p.default;
      const inDefs = def.inputs(params);
      for (const e of incoming.get(id) ?? []) {
        let v = outputs.get(e.from[0])?.[e.from[1]];
        if (v !== undefined) {
          // The connection rule allows number→bundle etc.; the engine applies the same conversion so a connected line never delivers a value of the wrong type.
          const sn = nodes.get(e.from[0]); const sd = sn && registry.nodeTypes.get(sn.type);
          const st = sd?.outputs(withDefaults(sd.params, sn!.params)).find((o) => o.name === e.from[1])?.type, dt = inDefs.find((i) => i.name === e.to[1])?.type;
          if (st && dt && st !== dt && typeConversions[`${st}->${dt}`]) { try { v = convert(st, dt, v); } catch (err) { errors.set(id, String((err as Error)?.message ?? err)); } }
          inputs[e.to[1]] = v;
        }
      } // a source with no output yet (error, missing plugin) leaves the port default
      const out: Record<string, unknown> = {};
      const muted = n.params[MUTE_KEY] === true; // a muted node passes its first matching input straight through
      const state = states.get(id) ?? {};
      states.set(id, state);
      const ctx: EvalCtx = { inputs, outputs: out, state, params, time, dt: opts.dt, rng };
      try { if (muted) { const ins = def.inputs(params); for (const o of def.outputs(params)) { const src = ins.find((i) => i.type === o.type) ?? ins.find((i) => typeConversions[`${i.type}->${o.type}`]); if (src && inputs[src.name] !== undefined) out[o.name] = src.type === o.type ? inputs[src.name] : convert(src.type, o.type, inputs[src.name]); } } else def.evaluate(ctx); errors.delete(id); } catch (err) { errors.set(id, String((err as Error)?.message ?? err)); dirty.delete(id); continue; }
      evalCount.set(id, (evalCount.get(id) ?? 0) + 1);
      const prev = outputs.get(id);
      outputs.set(id, out);
      if (!prev || !sameOutputs(prev, out)) {
        for (const e of outgoing.get(id) ?? []) dirty.add(e.to[0]);
      }
      dirty.delete(id);
    }
    time += opts.dt;
  }
  return {
    tick,
    runSteps(n: number) { for (let i = 0; i < n; i++) tick(); },
    reset(seed = opts.seed) { time = 0; rng = mulberry32(seed); outputs.clear(); states.clear(); evalCount.clear(); for (const id of order) dirty.add(id); },
    setParam(id: string, key: string, v: unknown) { (nodes.get(id) as NodeData).params[key] = v; dirty.add(id); },
    /** The node's params were edited in place: re-evaluate it (state and time are kept). */
    touch(id: string) { if (nodes.has(id)) dirty.add(id); },
    output(id: string, port: string) { return outputs.get(id)?.[port]; },
    evalCount(id: string) { return evalCount.get(id) ?? 0; },
    errors() { return new Map(errors); },
    get time() { return time; },
  };
}

function withDefaults(defs: { name: string; default: unknown }[], given: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...given };
  for (const d of defs) if (!(d.name in out)) out[d.name] = d.default;
  return out;
}
function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a instanceof Float32Array && b instanceof Float32Array) { if (a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; }
  if (typeof a === "object" && typeof b === "object" && a && b) { try { return JSON.stringify(a) === JSON.stringify(b); } catch { return false; } }
  return false;
}
function sameOutputs(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  const ka = Object.keys(a), kb = Object.keys(b); if (ka.length !== kb.length) return false;
  for (const k of ka) if (!sameValue(a[k], b[k])) return false; return true;
}

function topo(g: Graph): string[] {
  const indeg = new Map(g.nodes.map((n) => [n.id, 0]));
  const out = new Map<string, string[]>();
  for (const e of g.edges) {
    if (!indeg.has(e.from[0]) || !indeg.has(e.to[0])) throw new Error(`edge refers to an unknown node: ${e.from[0]} -> ${e.to[0]}`);
    indeg.set(e.to[0], indeg.get(e.to[0])! + 1);
    (out.get(e.from[0]) ?? out.set(e.from[0], []).get(e.from[0])!).push(e.to[0]);
  }
  const q = [...indeg].filter(([, d]) => d === 0).map(([id]) => id).sort();
  const res: string[] = [];
  for (let h = 0; h < q.length; h++) {
    const id = q[h]; res.push(id);
    for (const to of out.get(id) ?? []) { const d = indeg.get(to)! - 1; indeg.set(to, d); if (d === 0) q.push(to); }
  }
  if (res.length !== g.nodes.length) throw new Error("graph has a cycle");
  return res;
}
