import { GROUP_PREFIX, type EdgeData, type Graph, type GroupDef, type HelpExample, type NodeData } from "../../core/src";
import { copySelection } from "./clipboard";
import { store } from "./nodeCatalog";

/** A part the user keeps for later ("My patches"): a small graph with a name. It is NOT a show: a show is the whole document. Same node/line shape as a Help example, so both are added the same way. */
export interface Patch { format: "nodebase-patch"; version: 1; id: string; name: string; description: string; tags: string[]; created: string; nodes: NodeData[]; edges: EdgeData[] }

/** Kept for every app on this computer (not per app). Patches with nodes of an app that is not loaded show as "missing" but stay. */
export const patches = store<Patch[]>("nodebase-patches", []);

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
/** Tags are the words written with a leading # in the description box. */
export function splitNote(text: string): { description: string; tags: string[] } { const tags = [...text.matchAll(/#([^\s#]+)/g)].map((m) => m[1]); return { description: text.replace(/#[^\s#]+/g, "").replace(/\s+/g, " ").trim(), tags: [...new Set(tags)] }; }

/** The selected nodes (and the lines among them) as a patch; a single selected group gives what is INSIDE it. Null when nothing usable is selected. */
export function makePatch(graph: Graph, ids: Iterable<string>, name: string, note: string, now = new Date()): Patch | null {
  const list = [...ids]; const { description, tags } = splitNote(note);
  const only = list.length === 1 ? graph.nodes.find((n) => n.id === list[0]) : undefined;
  const def = only?.type.startsWith(GROUP_PREFIX) ? (graph.groups as GroupDef[]).find((g) => `${GROUP_PREFIX}${g.id}` === only.type) : undefined;
  const body = def ? { nodes: clone(def.nodes), edges: clone(def.edges) } : copySelection(graph, list);
  if (!body || !body.nodes.length || !name.trim()) return null;
  return { format: "nodebase-patch", version: 1, id: `p${now.getTime().toString(36)}${Math.random().toString(36).slice(2, 5)}`, name: name.trim(), description, tags, created: now.toISOString(), nodes: body.nodes, edges: body.edges };
}
/** Read a patch file. Throws a readable message when it is not a patch (for example a whole show). */
export function parsePatch(text: string): Patch {
  let v: Record<string, unknown>; try { v = JSON.parse(text) as Record<string, unknown>; } catch { throw new Error("JSON として読めません / Not valid JSON"); }
  if (v.format !== "nodebase-patch") throw new Error("パッチのファイルではありません（ショーのファイルは「開く」から） / Not a patch file (open a show with Open)");
  if (!Array.isArray(v.nodes) || !Array.isArray(v.edges) || typeof v.name !== "string") throw new Error("パッチの中身が足りません / The patch is incomplete");
  return { format: "nodebase-patch", version: 1, id: typeof v.id === "string" ? v.id : `p${Date.now().toString(36)}`, name: v.name, description: String(v.description ?? ""), tags: Array.isArray(v.tags) ? v.tags.map(String) : [], created: String(v.created ?? new Date().toISOString()), nodes: v.nodes as NodeData[], edges: v.edges as EdgeData[] };
}
export const patchAsExample = (p: Patch): HelpExample => ({ title: p.name, nodes: p.nodes.map((n) => ({ id: n.id, type: n.type, pos: n.pos, params: n.params })), edges: p.edges.map((e) => ({ from: e.from, to: e.to })) });
export const addPatch = (p: Patch) => patches.set([...patches.get().filter((x) => x.id !== p.id), p]);
export const removePatch = (id: string) => patches.set(patches.get().filter((x) => x.id !== id));
export const renamePatch = (id: string, name: string) => { if (name.trim()) patches.set(patches.get().map((x) => (x.id === id ? { ...x, name: name.trim() } : x))); };
export const missingTypes = (p: Patch, has: (type: string) => boolean): string[] => [...new Set(p.nodes.map((n) => n.type).filter((t) => !t.startsWith(GROUP_PREFIX) && !has(t)))];
