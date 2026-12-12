export interface NodeData { id: string; type: string; pos: [number, number]; params: Record<string, unknown>; missing?: boolean;
  /** Optional automation: param name -> keys `[time(s), value]` sorted by time. */
  tracks?: Record<string, [number, number][]> }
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
export const SCHEMA_VERSION = 2;

/**
 * Format migrations: MIGRATIONS[n] turns a version-n file into version n+1 (on the raw JSON, before validation).
 * v1 -> v2: `app` becomes an object (app-specific settings live there) and `plugins` entries get a string version.
 * Add the next step here when the format changes incompatibly, bump SCHEMA_VERSION, add a fixture under tests/fixtures.
 */
export const MIGRATIONS: Record<number, (raw: any) => any> = {
  0: (raw) => ({ ...raw, schemaVersion: 1 }),
  1: (raw) => ({ ...raw, schemaVersion: 2, app: raw.app && typeof raw.app === "object" && !Array.isArray(raw.app) ? raw.app : {},
    plugins: (Array.isArray(raw.plugins) ? raw.plugins : []).map((p: any) => ({ ...p, version: typeof p?.version === "string" ? p.version : String(p?.version ?? "0.0.0") })) }),
};

export function migrate(raw: any): Graph {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("invalid graph: not an object");
  let v = raw.schemaVersion ?? 0;
  if (typeof v !== "number") throw new Error("invalid graph: schemaVersion is not a number");
  if (v > SCHEMA_VERSION) throw new Error(`graph schemaVersion ${v} is newer than supported ${SCHEMA_VERSION}`);
  while (v < SCHEMA_VERSION) { const m = MIGRATIONS[v]; if (!m) throw new Error(`no migration from schemaVersion ${v}`); raw = m(raw); v = raw.schemaVersion; }
  const arr = (k: string): any[] => { const a = raw[k] ?? []; if (!Array.isArray(a)) throw new Error(`invalid graph: ${k} is not an array`); return a; };
  const ids = new Set<string>();
  const nodes: NodeData[] = arr("nodes").map((n, i) => {
    if (!n || typeof n !== "object" || typeof n.id !== "string" || typeof n.type !== "string") throw new Error(`invalid graph: node #${i} needs string id and type`);
    if (ids.has(n.id)) throw new Error(`invalid graph: duplicate node id "${n.id}"`);
    ids.add(n.id);
    const pos = Array.isArray(n.pos) && n.pos.length === 2 && n.pos.every((x: unknown) => Number.isFinite(x)) ? [n.pos[0], n.pos[1]] as [number, number] : [0, 0] as [number, number];
    const params = n.params && typeof n.params === "object" && !Array.isArray(n.params) ? n.params : {};
    let tracks: Record<string, [number, number][]> | undefined;
    if (n.tracks !== undefined) {
      if (!n.tracks || typeof n.tracks !== "object" || Array.isArray(n.tracks)) throw new Error(`invalid graph: node "${n.id}" tracks must be an object`);
      tracks = {};
      for (const [k, ks] of Object.entries(n.tracks as Record<string, unknown>)) {
        if (!Array.isArray(ks) || !ks.every((x) => Array.isArray(x) && x.length === 2 && Number.isFinite(x[0]) && Number.isFinite(x[1]))) throw new Error(`invalid graph: node "${n.id}" track "${k}" needs [time, value] keys`);
        tracks[k] = (ks as [number, number][]).map((x) => [x[0], x[1]] as [number, number]).sort((a, b) => a[0] - b[0]);
      }
    }
    return { ...n, pos, params, ...(tracks ? { tracks } : {}) };
  });
  const plugins = arr("plugins").map((x, i) => { if (!x || typeof x !== "object" || typeof x.id !== "string") throw new Error(`invalid graph: plugin #${i} needs a string id`); return x; });
  const groups = arr("groups").map((x, i) => { if (!x || typeof x !== "object" || Array.isArray(x) || typeof x.id !== "string") throw new Error(`invalid graph: group #${i} needs a string id`); return x; });
  const assets = arr("assets").map((x, i) => { if (!x || typeof x !== "object") throw new Error(`invalid graph: asset #${i} is not an object`); return x; });
  if (raw.app !== undefined && (!raw.app || typeof raw.app !== "object" || Array.isArray(raw.app))) throw new Error("invalid graph: app must be an object");
  const seenEdges = new Set<string>();
  const edges: EdgeData[] = arr("edges").map((e, i) => {
    const ok = (x: any) => Array.isArray(x) && x.length === 2 && typeof x[0] === "string" && typeof x[1] === "string";
    if (!e || !ok(e.from) || !ok(e.to)) throw new Error(`invalid graph: edge #${i} needs from/to [node, port]`);
    if (!ids.has(e.from[0]) || !ids.has(e.to[0])) throw new Error(`invalid graph: edge #${i} refers to an unknown node`);
    if (e.from[0] === e.to[0]) throw new Error(`invalid graph: edge #${i} connects node "${e.from[0]}" to itself`);
    const key = JSON.stringify([e.from, e.to]); if (seenEdges.has(key)) throw new Error(`invalid graph: edge #${i} is a duplicate`); seenEdges.add(key);
    return { from: [e.from[0], e.from[1]], to: [e.to[0], e.to[1]] };
  });
  return { schemaVersion: SCHEMA_VERSION, plugins, nodes, edges, groups, assets, ...(raw.app ? { app: raw.app } : {}) };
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
