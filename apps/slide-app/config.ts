// Slide Extractor (app side): which plugins to embed. The base and the shell do not know this file.
// Build: NODEBASE_APP=../slide-app/config.ts NODEBASE_APP_MAIN=../slide-app/main-io.ts npm run build -w @nodebase/shell
import type { Graph, Plugin } from "../../packages/core/src";
import { createHistory } from "../../packages/core/src";
import { createElement, Fragment } from "react";
import { stdPlugin } from "../../packages/std/src";
import { makeLayout, loadUiCore, VersionLabel, createOneUndo, standardFourPanel } from "../../packages/app-kit/src";
import { APP_ID, registerModes } from "./modes";
import { stepsPanel, previewPanel, resultsPanel } from "./panels";

registerModes();
const slidePlugin: Plugin = { id: "app.slide", version: "0.1.0", name: "Slide Extractor", description: "Slide and subtitle extraction from a presentation video (local engine).", register(host) { host.registerPanel(stepsPanel()); host.registerPanel(previewPanel()); host.registerPanel(resultsPanel()); } };
export const plugins: Plugin[] = [stdPlugin, slidePlugin];
export const jobIds: string[] = [];
export const spawnWorker = (): Worker => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
export function extend(graph: Graph): void { graph.nodes.length = 0; graph.edges.length = 0; graph.groups.length = 0; } // no graph: the app is a flow of steps
export async function makeHost(graph: Graph) {
  const core = await loadUiCore(), one = createOneUndo(core);
  return {
    layout: makeLayout(graph, core, { appId: APP_ID, standard: standardFourPanel, headerless: true }),
    toolbarExtra: createElement(Fragment, null, createElement(VersionLabel as (p: { appName?: string }) => JSX.Element, { appName: "Slide Extractor" })),
    historyFor: (g: Graph, owner: string) => { const h = createHistory(g, { max: Infinity, onStep: one.onStep(owner) }); one.detach(owner); one.attach(owner, h); return h; },
    undoRedo: (redo: boolean) => { if (redo) one.redo(); else one.undo(); },
  };
}
export { makeDemo } from "./demo";
