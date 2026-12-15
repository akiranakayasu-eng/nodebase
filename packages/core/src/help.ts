import { SCHEMA_VERSION, type Graph } from "./graph";
import { connectProblem } from "./connect";
import type { Registry } from "./registry";

/** Check every node's help examples: node types exist, ids are unique, ports exist, and each line is allowed to connect. Returns one message per problem (empty = fine). */
export function checkHelp(registry: Registry): string[] {
  const out: string[] = [];
  for (const def of registry.nodeTypes.values()) for (const [i, ex] of (def.help?.examples ?? []).entries()) {
    const tag = `${def.type} example #${i + 1} "${ex.title}"`;
    if (!ex.nodes.some((n) => n.type === def.type)) out.push(`${tag}: does not contain the node it explains`);
    const ids = new Set<string>(); let ok = true;
    for (const n of ex.nodes) { if (ids.has(n.id)) { out.push(`${tag}: duplicate id ${n.id}`); ok = false; } ids.add(n.id); if (!registry.nodeTypes.has(n.type)) { out.push(`${tag}: unknown node type ${n.type}`); ok = false; } }
    if (!ok) continue;
    const g: Graph = { schemaVersion: SCHEMA_VERSION, plugins: [], nodes: ex.nodes.map((n) => ({ id: n.id, type: n.type, pos: n.pos, params: { ...(n.params ?? {}) } })), edges: [], groups: [], assets: [] } as unknown as Graph;
    for (const e of ex.edges) { const prob = connectProblem(g, registry, e); if (prob) out.push(`${tag}: ${e.from.join(".")} → ${e.to.join(".")}: ${prob}`); else g.edges.push(e); }
  }
  return out;
}
