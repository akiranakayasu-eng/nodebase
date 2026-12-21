// Standard tools every nodebase app gets without writing anything: look at the graph, change a value, add / connect / remove nodes. App-neutral: they only know the graph format.
// 標準の道具: どのアプリでも、アプリが何も書かなくてもグラフを見て・値を変えて・ノードをつなげる。グラフの形式しか知らない。
import type { createHistory, Graph } from "../../core/src";
import type { AssistantTool, ToolRegistry } from "./tools";

/** Names that look like a secret (keys, tokens, passwords, Wi-Fi). Their values are never shown to Claude and Claude cannot set them. */
export const SECRET_NAME = /(api[-_ ]?key|secret|token|passw|passcode|credential|ssid|wifi|auth|private)/i;
const MAX_JSON = 8 * 1024;
/** A copy of `value` that is safe to show Claude: secret-looking names are replaced by "(hidden)", strings are cut at 200 characters, the whole text is cut at 8 KB. */
export function scrub(value: unknown): unknown {
  const walk = (v: unknown, depth: number): unknown => {
    if (typeof v === "string") return v.length > 200 ? v.slice(0, 200) + "…" : v;
    if (Array.isArray(v)) return depth > 6 ? "(deep)" : v.slice(0, 200).map((x) => walk(x, depth + 1));
    if (v && typeof v === "object") { if (depth > 6) return "(deep)"; const o: Record<string, unknown> = {}; for (const [k, x] of Object.entries(v as Record<string, unknown>)) o[k] = SECRET_NAME.test(k) ? "(hidden)" : walk(x, depth + 1); return o; }
    return v;
  };
  const out = walk(value, 0); const s = JSON.stringify(out) ?? "null";
  return s.length > MAX_JSON ? { truncated: true, text: s.slice(0, MAX_JSON) } : out;
}

export interface StandardToolsOptions {
  graph(): Graph; history(): ReturnType<typeof createHistory>;
  /** Node types the registry knows (so Claude cannot add an unknown one). */
  hasNodeType(type: string): boolean;
  /** Ports of a node type (for connect checks). Omit to skip the port check. */
  nextId?(type: string): string;
}
const obj = (properties: Record<string, unknown>, required: string[]) => ({ type: "object" as const, properties: properties as never, required });
const str = (description: string) => ({ type: "string" as const, description, minLength: 1, maxLength: 200 });

/** Register the standard tools. `edit` tools go through the app's history, so one instruction is one undo step. */
export function registerStandardTools(reg: ToolRegistry, o: StandardToolsOptions): void {
  const find = (id: string) => o.graph().nodes.find((n) => n.id === id);
  const t: AssistantTool[] = [
    { id: "graph.list", ja: "ノードの一覧", en: "List nodes", description: "List the nodes (id, type, parameters) and connections of the document. Values of secret-looking parameters are hidden.", schema: obj({}, []), risk: "read",
      run: () => ({ ok: true, result: scrub({ nodes: o.graph().nodes.map((n) => ({ id: n.id, type: n.type, params: n.params })), edges: o.graph().edges }) }) },
    { id: "graph.get", ja: "ノードの値を見る", en: "Read a node", description: "Read one node: its type and parameters.", schema: obj({ id: str("node id") }, ["id"]), risk: "read",
      run: (a) => { const n = find(a.id as string); return n ? { ok: true, result: scrub({ id: n.id, type: n.type, params: n.params }) } : { ok: false, reason: `no node "${a.id}"` }; } },
    { id: "graph.setParam", ja: "値を変える", en: "Set a value", description: "Set one parameter of a node (undoable).", schema: obj({ id: str("node id"), key: str("parameter name"), value: { description: "the new value (number, string or boolean)" } }, ["id", "key", "value"]), risk: "edit",
      run: (a) => { const n = find(a.id as string); if (!n) return { ok: false, reason: `no node "${a.id}"` }; const k = a.key as string; if (SECRET_NAME.test(k)) return { ok: false, reason: "that parameter cannot be changed by the assistant" }; const v = a.value; if (!["number", "string", "boolean"].includes(typeof v)) return { ok: false, reason: "value must be a number, string or boolean" }; o.history().setParam(n.id, k, v); return { ok: true, result: "ok" }; } },
    { id: "graph.addNode", ja: "ノードを足す", en: "Add a node", description: "Add a node of a known type (undoable). Returns its id.", schema: obj({ type: str("node type"), x: { type: "number" }, y: { type: "number" } }, ["type"]), risk: "edit",
      run: (a) => { const ty = a.type as string; if (!o.hasNodeType(ty)) return { ok: false, reason: `unknown node type "${ty}"` }; const id = o.nextId?.(ty) ?? `${ty.replace(/[^a-zA-Z0-9]/g, "")}${o.graph().nodes.length + 1}`; if (find(id)) return { ok: false, reason: `id "${id}" is taken` }; o.history().addNode({ id, type: ty, params: {}, pos: [typeof a.x === "number" ? a.x : 0, typeof a.y === "number" ? a.y : 0] }); return { ok: true, result: { id } }; } },
    { id: "graph.connect", ja: "つなぐ", en: "Connect", description: "Connect an output port to an input port (undoable). An input takes one source; connecting to an occupied input replaces it. Cycles are refused.", schema: obj({ from: str("source node id"), out: str("output port"), to: str("target node id"), in: str("input port") }, ["from", "out", "to", "in"]), risk: "edit",
      run: (a) => { if (!find(a.from as string) || !find(a.to as string)) return { ok: false, reason: "unknown node id" }; return o.history().connect({ from: [a.from as string, a.out as string], to: [a.to as string, a.in as string] }) ? { ok: true, result: "ok" } : { ok: false, reason: "refused (self-loop, duplicate or cycle)" }; } },
    { id: "graph.disconnect", ja: "つなぎを外す", en: "Disconnect", description: "Remove one connection (undoable).", schema: obj({ from: str("source node id"), out: str("output port"), to: str("target node id"), in: str("input port") }, ["from", "out", "to", "in"]), risk: "edit",
      run: (a) => { const e = o.graph().edges.find((x) => x.from[0] === a.from && x.from[1] === a.out && x.to[0] === a.to && x.to[1] === a.in); if (!e) return { ok: false, reason: "no such connection" }; o.history().disconnect(e); return { ok: true, result: "ok" }; } },
    { id: "graph.remove", ja: "ノードを消す", en: "Remove a node", description: "Remove a node and its connections (undoable).", schema: obj({ id: str("node id") }, ["id"]), risk: "edit",
      run: (a) => { if (!find(a.id as string)) return { ok: false, reason: `no node "${a.id}"` }; o.history().removeNode(a.id as string); return { ok: true, result: "ok" }; } },
  ];
  for (const x of t) reg.register(x);
}

/** `app.describe`: the app gives a summary of its state (a function returning JSON). Claude sees it scrubbed and cut at 8 KB. */
export function registerDescribeTool(reg: ToolRegistry, describe: () => unknown): void {
  reg.register({ id: "app.describe", ja: "アプリの状態", en: "App state", description: "Read a summary of the app's current state (modes, what is selected, what is playing).", schema: obj({}, []), risk: "read", run: () => ({ ok: true, result: scrub(describe()) }) });
}
