import type { EdgeData, Graph, NodeData } from "./graph";
import type { GroupDef } from "./groups";
import type { Registry } from "./registry";
import { GROUP_PREFIX } from "./groups";
import { withKey, type Key } from "./tracks";

interface Cmd { label: string; key?: string; t: number; /** what the edit touches, for `readOnlyAllow` */ op?: { type: "param"; id: string; key: string }; do(): void; undo(): void }

const same = (a: EdgeData, b: EdgeData) => a.from[0] === b.from[0] && a.from[1] === b.from[1] && a.to[0] === b.to[0] && a.to[1] === b.to[1];

/** The `linked` option of createHistory from the node types' `linkParams` (pass it when an app builds its own histories). */
export const linkedParams = (registry: Registry) => (n: NodeData, key: string, value: unknown): Record<string, unknown> | void => registry.nodeTypes.get(n.type)?.linkParams?.(key, value, n.params);
/** A step as seen by a host that keeps ONE undo sequence for the whole app (ui-core): `merged` steps do not add a new entry. */
export interface HistoryStep { label: string; /** grouping key (e.g. a slider being dragged) */ key?: string }
export function createHistory(graph: Graph, opts: { now?: () => number; mergeMs?: number; max?: number; onStep?: (s: HistoryStep) => void; /** While it returns true every edit, undo and redo is refused (nothing changes, nothing is recorded) and `onRefused` is called. For "connected: look but do not edit". */ readOnly?: () => boolean; /** With `readOnly`: parameter edits this returns true for are still allowed (e.g. an On/Off switch while everything else is look-only). Structure edits, undo and redo stay refused. */ readOnlyAllow?: (op: { type: "param"; id: string; key: string }) => boolean; onRefused?: () => void; /** Parameters that follow a changed one (e.g. two views of the same value): returns the other parameters to set in the SAME undo step. */ linked?: (node: NodeData, key: string, value: unknown) => Record<string, unknown> | void } = {}) {
  const now = opts.now ?? (() => Date.now());
  const mergeMs = opts.mergeMs ?? 500;
  const max = opts.max ?? 200;
  const done: Cmd[] = [];
  let undone: Cmd[] = [];

  let collect: Cmd[] | null = null;
  // A drag in progress (beginGesture … endGesture) is ONE undo step however long the pointer rests; otherwise edits with the same key merge within mergeMs.
  let gesture = false, fresh = false;
  const canMerge = (c: Cmd, last: Cmd | undefined): last is Cmd => {
    if (fresh) { fresh = false; return false; } // the first edit of a new gesture always starts a new step
    return !!(c.key && last && last.key === c.key && (gesture || c.t - last.t <= mergeMs));
  };
  const locked = (c?: Cmd) => { if (opts.readOnly?.()) { if (c?.op && opts.readOnlyAllow?.(c.op)) return false; opts.onRefused?.(); return true; } return false; };
  function push(c: Cmd) {
    if (locked(c)) return;
    c.do();
    if (collect) { collect.push(c); return; }
    const last = done[done.length - 1];
    if (canMerge(c, last)) {
      const prevUndo = last.undo; // keep the original starting value
      last.undo = prevUndo;
      last.do = c.do;
      last.t = c.t;
    } else {
      done.push(c);
      opts.onStep?.({ label: c.label, key: c.key });
      if (done.length > max) done.shift();
    }
    undone = [];
  }
  /** Several edits that the user sees as ONE action (move a selection, delete a selection): one undo step. */
  function batch(label: string, fn: () => void) {
    if (collect) { fn(); return; }
    const items: Cmd[] = []; collect = items;
    let failed = false, err: unknown;
    // If fn throws half-way, the edits already applied are still recorded, so Undo keeps working; the error is re-thrown afterwards.
    try { fn(); } catch (e) { failed = true; err = e; } finally { collect = null; }
    record(label, items);
    if (failed) throw err;
  }
  function record(label: string, items: Cmd[]) {
    if (!items.length) return;
    if (items.length === 1) { const c = items[0]; collect = null; // single edit: keep its own key/merge
      const last = done[done.length - 1];
      if (canMerge(c, last)) { last.do = c.do; last.t = c.t; } else { done.push(c); opts.onStep?.({ label: c.label, key: c.key }); if (done.length > max) done.shift(); }
      undone = []; return; }
    const key = items.every((c) => c.key) ? items.map((c) => c.key).join("+") : undefined;
    const c: Cmd = { label, key, t: items[items.length - 1].t, do: () => items.forEach((x) => x.do()), undo: () => [...items].reverse().forEach((x) => x.undo()) };
    const last = done[done.length - 1];
    if (canMerge(c, last)) { last.do = c.do; last.t = c.t; }
    else { done.push(c); opts.onStep?.({ label, key }); if (done.length > max) done.shift(); }
    undone = [];
  }
  /** Like `batch`, for work that waits (an assistant's instruction that calls tools one after another): everything done until `fn` settles is ONE undo step, even if `fn` throws. */
  async function batchAsync<T>(label: string, fn: () => Promise<T>): Promise<T> {
    if (collect) return fn();
    const items: Cmd[] = []; collect = items;
    try { return await fn(); } finally { collect = null; record(label, items); }
  }
  const node = (id: string) => graph.nodes.find((n) => n.id === id);

  return {
    batch, batchAsync,
    /** Start / end one drag: every edit with the same key in between is ONE undo step (no 0.5 s time limit). */
    beginGesture() { gesture = true; fresh = true; },
    endGesture() { gesture = false; fresh = false; const l = done[done.length - 1]; if (l) l.t = -1e15; /* never merge later edits into it */ },
    addNode(n: NodeData) {
      push({ label: "addNode", t: now(), do: () => { graph.nodes.push(n); }, undo: () => { graph.nodes.splice(graph.nodes.indexOf(n), 1); } });
    },
    removeNode(id: string) {
      const n = node(id); if (!n) return;
      let idx = -1; let removed: EdgeData[] = [];
      push({ label: "removeNode", t: now(),
        do: () => { idx = graph.nodes.indexOf(n); graph.nodes.splice(idx, 1);
          removed = graph.edges.filter((e) => e.from[0] === id || e.to[0] === id);
          graph.edges = graph.edges.filter((e) => !removed.includes(e)); },
        undo: () => { graph.nodes.splice(idx, 0, n); graph.edges.push(...removed); } });
    },
    /**
     * Connect an output to an input. Returns false (and changes nothing) for a self-loop, an exact duplicate or a connection
     * that would make a cycle. An input takes one source: connecting to an occupied input replaces the old edge (undo restores it).
     */
    connect(e: EdgeData): boolean {
      if (e.from[0] === e.to[0] || graph.edges.some((x) => same(x, e))) return false;
      const seen = new Set<string>(); const stack = [e.to[0]];
      while (stack.length) { const id = stack.pop()!; if (id === e.from[0]) return false; if (seen.has(id)) continue; seen.add(id); for (const x of graph.edges) if (x.from[0] === id) stack.push(x.to[0]); }
      const replaced = graph.edges.filter((x) => x.to[0] === e.to[0] && x.to[1] === e.to[1]);
      push({ label: "connect", t: now(), do: () => { graph.edges = graph.edges.filter((x) => !replaced.includes(x)); graph.edges.push(e); }, undo: () => { graph.edges.splice(graph.edges.indexOf(e), 1); graph.edges.push(...replaced); } });
      return true;
    },
    disconnect(e: EdgeData) {
      const found = graph.edges.find((x) => same(x, e)); if (!found) return;
      let idx = -1;
      push({ label: "disconnect", t: now(), do: () => { idx = graph.edges.indexOf(found); graph.edges.splice(idx, 1); }, undo: () => { graph.edges.splice(idx, 0, found); } });
    },
    /** Remove a parameter override (a group instance then follows the group's value again); undo puts it back. */
    clearParam(id: string, key: string) {
      const n = node(id); if (!n || !(key in n.params)) return;
      const old = n.params[key];
      push({ label: "clearParam", t: now(), do: () => { delete n.params[key]; }, undo: () => { n.params[key] = old; } });
    },
    setParam(id: string, key: string, value: unknown) {
      const n = node(id); if (!n) return;
      const patch: Record<string, unknown> = { ...(opts.linked?.(n, key, value) ?? {}), [key]: value };
      const before = Object.keys(patch).map((k) => [k, k in n.params, n.params[k]] as const);
      push({ label: "setParam", key: `p:${id}:${key}`, op: { type: "param", id, key }, t: now(),
        do: () => { Object.assign(n.params, patch); },
        undo: () => { for (const [k, had, old] of before) { if (had) n.params[k] = old; else delete n.params[k]; } } });
    },
    /** Put a key on a parameter track (replaces a key at the same time). */
    setKey(id: string, param: string, k: Key) {
      const n = node(id); if (!n) return;
      const had = n.tracks?.[param]; const hadTracks = !!n.tracks;
      push({ label: "setKey", t: now(), do: () => { n.tracks = { ...(n.tracks ?? {}), [param]: withKey(had ?? [], k) }; },
        undo: () => { if (!hadTracks) delete n.tracks; else { const t = { ...n.tracks! }; if (had) t[param] = had; else delete t[param]; n.tracks = t; } } });
    },
    /** Move one key to another time (its value stays). Dragging merges into one undo step. */
    moveKey(id: string, param: string, index: number, time: number) {
      const n = node(id); const keys = n?.tracks?.[param]; if (!n || !keys || !keys[index]) return;
      const before = keys; const moved = withKey(keys.filter((_, i) => i !== index), [Math.max(0, time), keys[index][1]] as Key);
      push({ label: "moveKey", key: `k:${id}:${param}:${index}`, t: now(), do: () => { n.tracks = { ...(n.tracks ?? {}), [param]: moved }; }, undo: () => { n.tracks = { ...(n.tracks ?? {}), [param]: before }; } });
    },
    /** Remove one key (by index) from a track; an empty track disappears. */
    removeKey(id: string, param: string, index: number) {
      const n = node(id); const keys = n?.tracks?.[param]; if (!n || !keys || !keys[index]) return;
      const before = n.tracks!;
      push({ label: "removeKey", t: now(), do: () => { const next = keys.filter((_, i) => i !== index); const t = { ...before }; if (next.length) t[param] = next; else delete t[param]; if (Object.keys(t).length) n.tracks = t; else delete n.tracks; },
        undo: () => { n.tracks = before; } });
    },
    moveNode(id: string, pos: [number, number]) {
      const n = node(id); if (!n) return;
      const old: [number, number] = [...n.pos];
      push({ label: "moveNode", key: `m:${id}`, t: now(), do: () => { n.pos = pos; }, undo: () => { n.pos = old; } });
    },
    /**
     * Fold the selected nodes into a new group definition and put one instance node in their place.
     * Edges crossing the boundary become group inputs/outputs; undo restores nodes, edges and removes the definition.
     * Returns the instance id, or undefined when nothing can be grouped (fewer than 1 node, unknown ids).
     */
    groupNodes(ids: string[], groupId: string, instanceId: string): string | undefined {
      const set = new Set(ids);
      const inner = graph.nodes.filter((n) => set.has(n.id));
      if (inner.length === 0 || graph.groups.some((g) => (g as GroupDef).id === groupId) || node(instanceId)) return undefined;
      const innerEdges = graph.edges.filter((e) => set.has(e.from[0]) && set.has(e.to[0]));
      const inEdges = graph.edges.filter((e) => !set.has(e.from[0]) && set.has(e.to[0]));
      const outEdges = graph.edges.filter((e) => set.has(e.from[0]) && !set.has(e.to[0]));
      const inputs: GroupDef["inputs"] = []; const outputs: GroupDef["outputs"] = [];
      for (const e of inEdges) { const name = `${e.to[0]}.${e.to[1]}`; if (!inputs.some((i) => i.name === name)) inputs.push({ name, node: e.to[0], port: e.to[1] }); }
      for (const e of outEdges) { const name = `${e.from[0]}.${e.from[1]}`; if (!outputs.some((o) => o.name === name)) outputs.push({ name, node: e.from[0], port: e.from[1] }); }
      const def: GroupDef = { id: groupId, nodes: inner.map((n) => ({ ...n, params: { ...n.params }, pos: [...n.pos] as [number, number] })), edges: innerEdges.map((e) => ({ from: [...e.from] as [string, string], to: [...e.to] as [string, string] })), inputs, outputs };
      const cx = inner.reduce((a, n) => a + n.pos[0], 0) / inner.length, cy = inner.reduce((a, n) => a + n.pos[1], 0) / inner.length;
      const inst: NodeData = { id: instanceId, type: GROUP_PREFIX + groupId, pos: [cx, cy], params: {} };
      const newEdges = [
        ...inEdges.map((e) => ({ from: e.from, to: [instanceId, `${e.to[0]}.${e.to[1]}`] as [string, string] })),
        ...outEdges.map((e) => ({ from: [instanceId, `${e.from[0]}.${e.from[1]}`] as [string, string], to: e.to })),
      ];
      const oldNodes = graph.nodes.slice(); const oldEdges = graph.edges.slice();
      push({ label: "groupNodes", t: now(),
        do: () => { graph.nodes = oldNodes.filter((n) => !set.has(n.id)).concat(inst); graph.edges = oldEdges.filter((e) => !set.has(e.from[0]) && !set.has(e.to[0])).concat(newEdges); (graph.groups as GroupDef[]).push(def); },
        undo: () => { graph.nodes = oldNodes.slice(); graph.edges = oldEdges.slice(); (graph.groups as GroupDef[]).splice((graph.groups as GroupDef[]).indexOf(def), 1); } });
      return instanceId;
    },
    /**
     * Ungroup: replace a group instance with its inner nodes (one undo step). Inner nodes keep their ids unless one is taken (then a number is added),
     * take this instance's overridden parameters, are placed around where the instance sat, and the outside lines are connected to the inner ports again.
     * Returns the new node ids, or undefined when the node is not a group instance.
     */
    ungroupNode(instanceId: string): string[] | undefined {
      const inst = node(instanceId); if (!inst || !inst.type.startsWith(GROUP_PREFIX)) return undefined;
      const def = (graph.groups as GroupDef[]).find((g) => g.id === inst.type.slice(GROUP_PREFIX.length)); if (!def) return undefined;
      const taken = new Set(graph.nodes.filter((n) => n.id !== instanceId).map((n) => n.id));
      const rename = new Map<string, string>();
      for (const n of def.nodes) { let id = n.id, i = 2; while (taken.has(id)) id = `${n.id}${i++}`; taken.add(id); rename.set(n.id, id); }
      const cx = def.nodes.reduce((a, n) => a + n.pos[0], 0) / Math.max(1, def.nodes.length), cy = def.nodes.reduce((a, n) => a + n.pos[1], 0) / Math.max(1, def.nodes.length);
      const nodes: NodeData[] = def.nodes.map((n) => {
        const params = { ...n.params };
        for (const [k, v] of Object.entries(inst.params)) { const i = k.indexOf("."); if (i > 0 && k.slice(0, i) === n.id) params[k.slice(i + 1)] = v; }
        return { ...n, id: rename.get(n.id)!, params, pos: [n.pos[0] - cx + inst.pos[0], n.pos[1] - cy + inst.pos[1]] as [number, number] };
      });
      const inner: EdgeData[] = def.edges.map((e) => ({ from: [rename.get(e.from[0])!, e.from[1]] as [string, string], to: [rename.get(e.to[0])!, e.to[1]] as [string, string] }));
      const outer: EdgeData[] = [];
      for (const e of graph.edges) {
        if (e.to[0] === instanceId) { const p = def.inputs.find((i) => i.name === e.to[1]); if (p) outer.push({ from: e.from, to: [rename.get(p.node)!, p.port] }); }
        else if (e.from[0] === instanceId) { const p = def.outputs.find((o) => o.name === e.from[1]); if (p) outer.push({ from: [rename.get(p.node)!, p.port], to: e.to }); }
      }
      const oldNodes = graph.nodes.slice(); const oldEdges = graph.edges.slice(); const oldGroups = (graph.groups as GroupDef[]).slice();
      const stillUsed = graph.nodes.some((n) => n.id !== instanceId && n.type === inst.type);
      push({ label: "ungroupNodes", t: now(),
        do: () => { graph.nodes = oldNodes.filter((n) => n.id !== instanceId).concat(nodes); graph.edges = oldEdges.filter((e) => e.from[0] !== instanceId && e.to[0] !== instanceId).concat(inner, outer); if (!stillUsed) graph.groups = oldGroups.filter((g) => g !== def); },
        undo: () => { graph.nodes = oldNodes.slice(); graph.edges = oldEdges.slice(); graph.groups = oldGroups.slice(); } });
      return nodes.map((n) => n.id);
    },
    /** The shared undo sequence dropped this owner's oldest step (capacity): forget it here too. */
    dropOldest() { done.shift(); },
    undo() { if (locked()) return; const c = done.pop(); if (c) { c.undo(); undone.push(c); } },
    redo() { if (locked()) return; const c = undone.pop(); if (c) { c.do(); done.push(c); } },
    get canUndo() { return done.length > 0; },
    get canRedo() { return undone.length > 0; },
    get size() { return done.length; },
  };
}
