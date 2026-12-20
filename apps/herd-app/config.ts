// Herd Studio (app side): which plugins to embed. The base and the shell do not know this file.
// Build: NODEBASE_APP=../herd-app/config.ts npm run build -w @nodebase/shell
import type { Graph, Plugin } from "../../packages/core/src";
import { stdPlugin } from "../../packages/std/src";
import { herdPlugin } from "../../packages/herd/src";
import { createHistory } from "../../packages/core/src";
import { createElement, Fragment } from "react";
import { makeLayout, loadUiCore, VersionLabel, createOneUndo } from "../../packages/app-kit/src";
import { APP_ID, modes, registerModes } from "./modes";

registerModes();
export const plugins: Plugin[] = [stdPlugin, herdPlugin];
export const jobIds: string[] = [];
export const spawnWorker = (): Worker => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });

/** Start graph: a viewer (two sliders, also moved by dragging in the Observe panel) -> the brain of 100 free individuals. */
export function extend(graph: Graph): void {
  graph.nodes.length = 0; graph.edges.length = 0; graph.groups.length = 0;
  const n = (id: string, type: string, pos: [number, number], params: Record<string, unknown> = {}) => graph.nodes.push({ id, type, pos, params });
  n("herd.vx", "std.const", [40, 60], { value: 0.5 }); n("herd.vy", "std.const", [40, 300], { value: 0.5 });
  n("herd.brain", "herd.brain", [320, 100], { count: 100 });
  graph.edges.push({ from: ["herd.vx", "out"], to: ["herd.brain", "viewerX"] }, { from: ["herd.vy", "out"], to: ["herd.brain", "viewerY"] });
}

export async function makeHost(graph: Graph) {
  const core = await loadUiCore(), one = createOneUndo(core), standard = modes[0].layout!;
  return {
    layout: makeLayout(graph, core, { appId: APP_ID, standard }),
    toolbarExtra: createElement(Fragment, null, createElement(VersionLabel)),
    historyFor: (g: Graph, owner: string) => { const h = createHistory(g, { max: Infinity, onStep: one.onStep(owner) }); one.detach(owner); one.attach(owner, h); return h; },
    undoRedo: (redo: boolean) => { if (redo) one.redo(); else one.undo(); },
  };
}
