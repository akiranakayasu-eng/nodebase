export interface NodeData { id: string; type: string; pos: [number, number]; params: Record<string, unknown>; missing?: boolean }
export interface EdgeData { from: [string, string]; to: [string, string] }
export interface Graph {
  schemaVersion: number;
  plugins: { id: string; version: string }[];
  nodes: NodeData[];
  edges: EdgeData[];
  groups: unknown[];
  assets: unknown[];
}
export const SCHEMA_VERSION = 1;

export function migrate(raw: any): Graph {
  const v = raw?.schemaVersion ?? 0;
  if (v > SCHEMA_VERSION) throw new Error(`graph schemaVersion ${v} is newer than supported ${SCHEMA_VERSION}`);
  return {
    schemaVersion: SCHEMA_VERSION,
    plugins: raw.plugins ?? [],
    nodes: raw.nodes ?? [],
    edges: raw.edges ?? [],
    groups: raw.groups ?? [],
    assets: raw.assets ?? [],
  };
}

const sortKeys = (o: Record<string, unknown>) => Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]]));

export function saveGraph(g: Graph): string {
  const out = {
    schemaVersion: g.schemaVersion,
    plugins: [...g.plugins].sort((a, b) => a.id.localeCompare(b.id)),
    nodes: [...g.nodes].sort((a, b) => a.id.localeCompare(b.id)).map((n) => ({ ...n, params: sortKeys(n.params) })),
    edges: [...g.edges].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
    groups: g.groups,
    assets: g.assets,
  };
  return JSON.stringify(out, null, 2);
}

export function loadGraph(json: string): Graph { return migrate(JSON.parse(json)); }
