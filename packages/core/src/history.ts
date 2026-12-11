import type { EdgeData, Graph, NodeData } from "./graph";

interface Cmd { label: string; key?: string; t: number; do(): void; undo(): void }

const same = (a: EdgeData, b: EdgeData) => a.from[0] === b.from[0] && a.from[1] === b.from[1] && a.to[0] === b.to[0] && a.to[1] === b.to[1];

export function createHistory(graph: Graph, opts: { now?: () => number; mergeMs?: number; max?: number } = {}) {
  const now = opts.now ?? (() => Date.now());
  const mergeMs = opts.mergeMs ?? 500;
  const max = opts.max ?? 200;
  const done: Cmd[] = [];
  let undone: Cmd[] = [];

  function push(c: Cmd) {
    c.do();
    const last = done[done.length - 1];
    if (c.key && last && last.key === c.key && c.t - last.t <= mergeMs) {
      const prevUndo = last.undo; // keep the original starting value
      last.undo = prevUndo;
      last.do = c.do;
      last.t = c.t;
    } else {
      done.push(c);
      if (done.length > max) done.shift();
    }
    undone = [];
  }
  const node = (id: string) => graph.nodes.find((n) => n.id === id);

  return {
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
    setParam(id: string, key: string, value: unknown) {
      const n = node(id); if (!n) return;
      const had = key in n.params; const old = n.params[key];
      push({ label: "setParam", key: `p:${id}:${key}`, t: now(),
        do: () => { n.params[key] = value; },
        undo: () => { if (had) n.params[key] = old; else delete n.params[key]; } });
    },
    moveNode(id: string, pos: [number, number]) {
      const n = node(id); if (!n) return;
      const old: [number, number] = [...n.pos];
      push({ label: "moveNode", key: `m:${id}`, t: now(), do: () => { n.pos = pos; }, undo: () => { n.pos = old; } });
    },
    undo() { const c = done.pop(); if (c) { c.undo(); undone.push(c); } },
    redo() { const c = undone.pop(); if (c) { c.do(); done.push(c); } },
    get canUndo() { return done.length > 0; },
    get canRedo() { return undone.length > 0; },
    get size() { return done.length; },
  };
}
