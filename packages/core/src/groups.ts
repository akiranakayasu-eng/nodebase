import type { EdgeData, Graph, NodeData } from "./graph";

/** A reusable sub-graph. Instances are nodes with type `group:<id>`. */
export interface GroupDef {
  id: string;
  nodes: NodeData[];
  edges: EdgeData[];
  inputs: { name: string; node: string; port: string }[];
  outputs: { name: string; node: string; port: string }[];
}
export const GROUP_PREFIX = "group:";

/**
 * Flatten group instances into a plain graph (ids become `instance/inner`).
 * Instance params of the form `"<innerNodeId>.<param>"` override inner node params,
 * so one definition can be duplicated into many differently-set copies.
 * Nested groups are expanded recursively; cycles in definitions throw.
 */
export type GroupOutputMap = Map<string, Record<string, [string, string]>>;

/** Like expandGroups, plus where each top-level instance's named outputs live in the flat graph (for debug/scope). */
export function expandGroupsEx(graph: Graph): { graph: Graph; outputs: GroupOutputMap } {
  const outputs: GroupOutputMap = new Map();
  const g = expandImpl(graph, outputs);
  return { graph: g, outputs };
}
export function expandGroups(graph: Graph): Graph { return expandImpl(graph); }

function expandImpl(graph: Graph, outMap?: GroupOutputMap): Graph {
  const defs = new Map((graph.groups as GroupDef[]).map((g) => [g.id, g]));
  const resolved = new Map<string, GroupDef>();
  /** Flatten a definition (its nested groups too) so its inputs/outputs point at plain nodes. */
  const resolve = (gid: string, stack: string[]): GroupDef | undefined => {
    if (stack.includes(gid)) throw new Error(`group cycle: ${[...stack, gid].join(" -> ")}`);
    const hit = resolved.get(gid); if (hit) return hit;
    const def = defs.get(gid); if (!def) return undefined;
    const flat = flatten(def.nodes, def.edges, def.inputs, def.outputs, [...stack, gid]);
    const r: GroupDef = { id: gid, ...flat }; resolved.set(gid, r); return r;
  };
  type Port = { name: string; node: string; port: string };
  const flatten = (nodes: NodeData[], edges: EdgeData[], inputs: Port[], outputs: Port[], stack: string[]) => {
    let outNodes: NodeData[] = []; let outEdges: EdgeData[] = edges.map((e) => ({ from: [...e.from] as [string, string], to: [...e.to] as [string, string] }));
    let ins = inputs.map((x) => ({ ...x })); let outs = outputs.map((x) => ({ ...x }));
    for (const n of nodes) {
      if (!n.type.startsWith(GROUP_PREFIX)) { outNodes.push(n); continue; }
      const def = resolve(n.type.slice(GROUP_PREFIX.length), stack);
      if (!def) { outNodes.push({ ...n, missing: true }); continue; }
      if (outMap && stack.length === 0) outMap.set(n.id, Object.fromEntries(def.outputs.map((o) => [o.name, [`${n.id}/${o.node}`, o.port] as [string, string]])));
      const innerNodes = def.nodes.map((m) => {
        const params = { ...m.params };
        for (const [k, v] of Object.entries(n.params)) { const i = k.indexOf("."); if (i > 0 && k.slice(0, i) === m.id) params[k.slice(i + 1)] = v; }
        return { ...m, id: `${n.id}/${m.id}`, params, pos: [...m.pos] as [number, number] };
      });
      const innerEdges = def.edges.map((e) => ({ from: [`${n.id}/${e.from[0]}`, e.from[1]] as [string, string], to: [`${n.id}/${e.to[0]}`, e.to[1]] as [string, string] }));
      const mapIn = (name: string) => def.inputs.find((x) => x.name === name);
      const mapOut = (name: string) => def.outputs.find((x) => x.name === name);
      const rewired: EdgeData[] = [];
      for (const e of outEdges) {
        let { from, to } = e;
        if (to[0] === n.id) { const i = mapIn(to[1]); if (!i) continue; to = [`${n.id}/${i.node}`, i.port]; }
        if (from[0] === n.id) { const o = mapOut(from[1]); if (!o) continue; from = [`${n.id}/${o.node}`, o.port]; }
        rewired.push({ from, to });
      }
      // The enclosing definition's own exposed ports may point at this instance.
      ins = ins.map((x) => { if (x.node !== n.id) return x; const i = mapIn(x.port); return i ? { ...x, node: `${n.id}/${i.node}`, port: i.port } : x; });
      outs = outs.map((x) => { if (x.node !== n.id) return x; const o = mapOut(x.port); return o ? { ...x, node: `${n.id}/${o.node}`, port: o.port } : x; });
      outEdges = [...rewired, ...innerEdges]; outNodes = [...outNodes, ...innerNodes];
    }
    return { nodes: outNodes, edges: outEdges, inputs: ins, outputs: outs };
  };
  const r = flatten(graph.nodes, graph.edges, [], [], []);
  return { ...graph, nodes: r.nodes, edges: r.edges };
}

/** Group port definitions for a group instance node (so the UI can draw ports). */
export function groupPorts(graph: Graph, type: string): { inputs: string[]; outputs: string[] } | undefined {
  const g = (graph.groups as GroupDef[]).find((x) => `${GROUP_PREFIX}${x.id}` === type);
  return g ? { inputs: g.inputs.map((i) => i.name), outputs: g.outputs.map((o) => o.name) } : undefined;
}
