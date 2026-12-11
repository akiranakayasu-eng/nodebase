export interface NodeData { id: string; type: string; pos: [number, number]; params: Record<string, unknown>; missing?: boolean }
export interface EdgeData { from: [string, string]; to: [string, string] }
export interface Graph {
  schemaVersion: number;
  plugins: { id: string; version: string }[];
  nodes: NodeData[];
  edges: EdgeData[];
  groups: unknown[];
  assets: unknown[];
  /** App-specific settings, `{ "<appId>": any JSON }`. The base never interprets it; it round-trips unchanged. */
  app?: Record<string, unknown>;
}
export const SCHEMA_VERSION = 1;

export function migrate(raw: any): Graph {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("invalid graph: not an object");
  const v = raw.schemaVersion ?? 0;
  if (typeof v !== "number") throw new Error("invalid graph: schemaVersion is not a number");
  if (v > SCHEMA_VERSION) throw new Error(`graph schemaVersion ${v} is newer than supported ${SCHEMA_VERSION}`);
  const arr = (k: string): any[] => { const a = raw[k] ?? []; if (!Array.isArray(a)) throw new Error(`invalid graph: ${k} is not an array`); return a; };
  const ids = new Set<string>();
  const nodes: NodeData[] = arr("nodes").map((n, i) => {
    if (!n || typeof n !== "object" || typeof n.id !== "string" || typeof n.type !== "string") throw new Error(`invalid graph: node #${i} needs string id and type`);
    if (ids.has(n.id)) throw new Error(`invalid graph: duplicate node id "${n.id}"`);
    ids.add(n.id);
    const pos = Array.isArray(n.pos) && n.pos.length === 2 && n.pos.every((x: unknown) => Number.isFinite(x)) ? [n.pos[0], n.pos[1]] as [number, number] : [0, 0] as [number, number];
    const params = n.params && typeof n.params === "object" && !Array.isArray(n.params) ? n.params : {};
    return { ...n, pos, params };
  });
  const edges: EdgeData[] = arr("edges").map((e, i) => {
    const ok = (x: any) => Array.isArray(x) && x.length === 2 && typeof x[0] === "string" && typeof x[1] === "string";
    if (!e || !ok(e.from) || !ok(e.to)) throw new Error(`invalid graph: edge #${i} needs from/to [node, port]`);
    if (!ids.has(e.from[0]) || !ids.has(e.to[0])) throw new Error(`invalid graph: edge #${i} refers to an unknown node`);
    return { from: [e.from[0], e.from[1]], to: [e.to[0], e.to[1]] };
  });
  return { schemaVersion: SCHEMA_VERSION, plugins: arr("plugins"), nodes, edges, groups: arr("groups"), assets: arr("assets"), ...(raw.app && typeof raw.app === "object" && !Array.isArray(raw.app) ? { app: raw.app } : {}) };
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
    ...(g.app ? { app: g.app } : {}),
  };
  return JSON.stringify(out, null, 2);
}

export function loadGraph(json: string): Graph { return migrate(JSON.parse(json)); }
