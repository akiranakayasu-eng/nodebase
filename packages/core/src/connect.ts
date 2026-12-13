import type { Graph, EdgeData } from "./graph";
import type { Registry } from "./registry";
import { typeConversions } from "./types";
import { groupPorts } from "./groups";

/** Can an output of type `a` feed an input of type `b`? (same type, the app's type rule, or a built-in conversion) */
export function typesCompatible(registry: Registry, a: string, b: string): boolean {
  return a === b || (registry.typeRule ? registry.typeRule(a, b) : !!typeConversions[`${a}->${b}`]);
}

/** Why a line cannot be made (a short bilingual sentence), or null when it can. Used while dragging a line and when it is dropped. */
export function connectProblem(graph: Graph, registry: Registry, e: EdgeData): string | null {
  if (e.from[0] === e.to[0]) return "同じノードにはつなげません / A node cannot connect to itself";
  if (graph.edges.some((x) => x.from[0] === e.from[0] && x.from[1] === e.from[1] && x.to[0] === e.to[0] && x.to[1] === e.to[1])) return "すでにつながっています / Already connected";
  const port = (id: string, name: string, side: "in" | "out") => {
    const n = graph.nodes.find((x) => x.id === id); if (!n) return undefined; const def = registry.nodeTypes.get(n.type); const gp = groupPorts(graph, n.type);
    const list = def ? (side === "in" ? def.inputs(n.params) : def.outputs(n.params)) : gp ? (side === "in" ? gp.inputs : gp.outputs).map((nm) => ({ name: nm, type: "bundle" })) : [];
    return list.find((p) => p.name === name);
  };
  const a = port(e.from[0], e.from[1], "out"), b = port(e.to[0], e.to[1], "in");
  if (!a) return "出力が見つかりません / Output port not found";
  if (!b) return "入力が見つかりません / Input port not found";
  if (a && b && !typesCompatible(registry, a.type, b.type)) return `型が合いません: ${a.type} → ${b.type} / Types do not match`;
  const seen = new Set<string>(); const stack = [e.to[0]];
  while (stack.length) { const id = stack.pop()!; if (id === e.from[0]) return "輪になってしまいます / This would make a loop"; if (seen.has(id)) continue; seen.add(id); for (const x of graph.edges) if (x.from[0] === id) stack.push(x.to[0]); }
  return null;
}
