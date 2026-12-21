// Herd Studio (app side): which plugins to embed. The base and the shell do not know this file.
// Build: NODEBASE_APP=../herd-app/config.ts npm run build -w @nodebase/shell
import type { Graph, Plugin } from "../../packages/core/src";
import { stdPlugin } from "../../packages/std/src";
import { herdPlugin } from "../../packages/herd/src";
import { createHistory, saveGraph, loadGraph } from "../../packages/core/src";
import { herdScenario } from "./demo-scenario";
import { createElement, Fragment } from "react";
import { makeLayout, loadUiCore, VersionLabel, createOneUndo } from "../../packages/app-kit/src";
import { APP_ID, modes, registerModes } from "./modes";
import { herdAssistantPlugin, assistantRefs } from "./assistant";

registerModes();
export const plugins: Plugin[] = [stdPlugin, herdPlugin, herdAssistantPlugin];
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
  assistantRefs.graph = graph;
  const core = await loadUiCore(), one = createOneUndo(core), standard = modes[0].layout!;
  return {
    layout: makeLayout(graph, core, { appId: APP_ID, standard }),
    toolbarExtra: createElement(Fragment, null, createElement(VersionLabel)),
    historyFor: (g: Graph, owner: string) => { const h = createHistory(g, { max: Infinity, onStep: one.onStep(owner) }); one.detach(owner); one.attach(owner, h); if (g === graph) assistantRefs.history = h; return h; },
    undoRedo: (redo: boolean) => { if (redo) one.redo(); else one.undo(); },
  };
}

/** The auto demo (nodebase.demo/1): points and reads only, on a copy it can restore. This app has no device output, so there are no device tools. */
export function makeDemo(ctx: { graph: Graph }) {
  return {
    scenarios: [{ id: "herd-tour", scenario: herdScenario }],
    deviceTools: [] as string[],
    async callTool(_id: string) { return { ok: false as const, reason: "no tools" }; },
    async snapshot() { return saveGraph(ctx.graph); },
    async restore(token: unknown) { const g = loadGraph(String(token)); ctx.graph.nodes.splice(0, ctx.graph.nodes.length, ...g.nodes); ctx.graph.edges.splice(0, ctx.graph.edges.length, ...g.edges); },
    catalog: { tools: [] as string[], testids: [] as string[] },
  };
}
