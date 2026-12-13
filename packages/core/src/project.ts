import { loadGraph, saveGraph, type Graph } from "./graph";

/** Format v3: one file holds several graphs plus documents of other kinds (owned by plugins) and app settings. */
export const PROJECT_VERSION = 3;
export interface ProjectDoc { type: string; data: unknown }
export interface Project {
  schemaVersion: typeof PROJECT_VERSION;
  /** Graphs by id. Each is a Graph without its own schemaVersion/app (those live on the project). A v2 file becomes the graph "main". */
  graphs: Record<string, Graph>;
  /** Documents that are not graphs (3D scene, media, timeline...): a plugin owns `type`; the base round-trips `data` untouched. */
  docs: Record<string, ProjectDoc>;
  /** App-specific settings `{ "<appId>": any JSON }`, round-tripped untouched. */
  app?: Record<string, unknown>;
}
const isObj = (x: unknown): x is Record<string, any> => !!x && typeof x === "object" && !Array.isArray(x);

export function loadProject(json: string): Project {
  const raw = JSON.parse(json);
  if (!isObj(raw)) throw new Error("invalid project: not an object");
  const v = raw.schemaVersion ?? 0;
  if (typeof v !== "number") throw new Error("invalid project: schemaVersion is not a number");
  if (v > PROJECT_VERSION) throw new Error(`project schemaVersion ${v} is newer than supported ${PROJECT_VERSION}`);
  if (v < 3) { // v0-v2: a single graph, becomes "main"; its app field moves up to the project
    const g = loadGraph(json); const { app, ...rest } = g;
    return { schemaVersion: 3, graphs: { main: { ...rest, schemaVersion: 2 } as Graph }, docs: {}, ...(app ? { app } : {}) };
  }
  if (!isObj(raw.graphs)) throw new Error("invalid project: graphs must be an object");
  const graphs: Record<string, Graph> = {};
  for (const [id, g] of Object.entries(raw.graphs)) {
    if (!isObj(g)) throw new Error(`invalid project: graph "${id}" is not an object`);
    try { graphs[id] = loadGraph(JSON.stringify({ ...g, schemaVersion: 2 })); } catch (e) { throw new Error(`graph "${id}": ${(e as Error).message}`); }
  }
  const docs: Record<string, ProjectDoc> = {};
  for (const [id, d] of Object.entries(raw.docs ?? {})) {
    if (!isObj(d) || typeof d.type !== "string") throw new Error(`invalid project: doc "${id}" needs a string type`);
    docs[id] = { type: d.type, data: d.data };
  }
  if (raw.docs !== undefined && !isObj(raw.docs)) throw new Error("invalid project: docs must be an object");
  if (raw.app !== undefined && !isObj(raw.app)) throw new Error("invalid project: app must be an object");
  return { schemaVersion: 3, graphs, docs, ...(raw.app ? { app: raw.app } : {}) };
}

export function saveProject(p: Project): string {
  const graphs = Object.fromEntries(Object.keys(p.graphs).sort().map((id) => { const { schemaVersion: _s, app: _a, ...g } = JSON.parse(saveGraph(p.graphs[id])); return [id, g]; }));
  const docs = Object.fromEntries(Object.keys(p.docs).sort().map((id) => [id, p.docs[id]]));
  return JSON.stringify({ schemaVersion: PROJECT_VERSION, graphs, docs, ...(p.app ? { app: p.app } : {}) }, null, 2);
}
