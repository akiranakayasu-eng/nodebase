// Choreo Scope (app side): which plugins to embed. The base and the shell do not know this file.
// Build: NODEBASE_APP=../choreo-app/config.ts npm run build -w @nodebase/shell
import type { Graph, Plugin } from "../../packages/core/src";
import { createHistory } from "../../packages/core/src";
import { createElement, Fragment } from "react";
import { stdPlugin } from "../../packages/std/src";
import { sensePlugin, bodyPlugin, bodyFeaturesPlugin, linkPlugin, bodyPanel, registerFullscreenCommand } from "../../packages/ui/src";
import { makeLayout, loadUiCore, VersionLabel, createOneUndo } from "../../packages/app-kit/src";
import { choreoPanel, choreoView3dPanel } from "../../packages/choreo/src";
import { APP_ID, standard, registerModes } from "./modes";
import { bindSettings } from "./settings";
import { assistantPlugin, track } from "./assistant";

registerModes();
if (typeof document !== "undefined") registerFullscreenCommand(); // View ▸ Full screen (F over a 3D view)
const choreoPlugin: Plugin = { id: "app.choreo", version: "0.1.0", name: "Choreo Scope", description: "Space-relation traces of takes (wall, floor area, partner, height, reach).", requires: ["sense-body"], register(host) { host.registerPanel(choreoPanel()); host.registerPanel(choreoView3dPanel()); host.registerPanel(bodyPanel()); } };
export const plugins: Plugin[] = [stdPlugin, sensePlugin, bodyPlugin, bodyFeaturesPlugin, linkPlugin, choreoPlugin, assistantPlugin(() => true)]; // Choreo Scope sends nothing to equipment yet, so the assistant is always in dry run
export const jobIds: string[] = [];
export const spawnWorker = (): Worker => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });

/** App-side start graph: body presence -> a smoothed value, so the graph mode is not empty. Takes themselves live in the Choreo panel, not in the graph. */
export function extend(graph: Graph): void {
  graph.nodes.length = 0; graph.edges.length = 0; graph.groups.length = 0;
  graph.nodes.push({ id: "cs.presence", type: "sense.body.presence", pos: [40, 60], params: {} }, { id: "cs.smooth", type: "link.smooth", pos: [320, 60], params: { attack: 0.1, release: 0.5 } });
  graph.edges.push({ from: ["cs.presence", "speed"], to: ["cs.smooth", "in"] });
}

export async function makeHost(graph: Graph) {
  const core = await loadUiCore();
  bindSettings(graph);
  const one = createOneUndo(core);
  return {
    layout: makeLayout(graph, core, { appId: APP_ID, standard }),
    toolbarExtra: createElement(Fragment, null, createElement(VersionLabel as (p: { appName?: string }) => JSX.Element, { appName: "Choreo Scope" })),
    historyFor: (g: Graph, owner: string) => { const h = createHistory(g, { max: Infinity, onStep: one.onStep(owner) }); one.detach(owner); one.attach(owner, h); if (g === graph) track(g, h); return h; },
    undoRedo: (redo: boolean) => { if (redo) one.redo(); else one.undo(); },
  };
}

export { makeDemo } from "./demo";
