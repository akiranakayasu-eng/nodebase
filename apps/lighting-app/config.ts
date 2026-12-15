// 照明ノードアプリ（アプリ側）: どのプラグインを組み込むか。基盤・シェルはここを知らない。
// Lighting node app (app side): which plugins to embed. The base and the shell do not know this file.
// 使い方 / Build: NODEBASE_APP=../lighting-app/config.ts npm run build -w @nodebase/shell
import type { Graph, Plugin } from "../../packages/core/src";
import { stdPlugin } from "../../packages/std/src";
import { createLightingPlugin, registerFixtureMode, sampleRgbMode } from "../../packages/lighting/src";

const sampleFixturePlugin: Plugin = {
  id: "app.sample-fixtures", version: "0.1.0", name: "Sample fixtures", description: "A few fixture definitions to start with.", requires: ["lighting"],
  register(host) { registerFixtureMode(host, "lighting.fixture.rgb4", sampleRgbMode); },
};
export const plugins: Plugin[] = [stdPlugin, createLightingPlugin(), sampleFixturePlugin];
export const jobIds: string[] = [];
export const spawnWorker = (): Worker => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });

/** App-side additions to the neutral demo graph: three sliders -> one RGB fixture -> universe 1. */
export function extend(graph: Graph): void {
  graph.nodes.length = 0; graph.edges.length = 0; graph.groups.length = 0; // 照明専用の初期画面: 中立なデモのノードは消す / lighting-only start screen: drop the neutral demo nodes
  const n = (id: string, type: string, pos: [number, number], params: Record<string, unknown> = {}) => graph.nodes.push({ id, type, pos, params });
  n("lx.dim", "std.const", [40, 60], { value: 1 });
  n("lx.r", "std.const", [40, 160], { value: 1 });
  n("lx.g", "std.const", [40, 260], { value: 0.4 });
  n("lx.b", "std.const", [40, 360], { value: 0.1 });
  n("lx.fixture", "lighting.fixture.rgb4", [320, 200]);
  n("lx.universe", "lighting.universe", [620, 200], { count: 1, addresses: [1] });
  graph.edges.push(
    { from: ["lx.dim", "out"], to: ["lx.fixture", "Dimmer"] },
    { from: ["lx.r", "out"], to: ["lx.fixture", "ColorAdd_R"] },
    { from: ["lx.g", "out"], to: ["lx.fixture", "ColorAdd_G"] },
    { from: ["lx.b", "out"], to: ["lx.fixture", "ColorAdd_B"] },
    { from: ["lx.fixture", "slots"], to: ["lx.universe", "f1"] },
  );
}

// 配置・Undo の部品は共通パッケージ packages/app-kit のもの。このアプリの名前と既定の配置だけをここで渡す。
// Layout / undo parts come from packages/app-kit; only this app's id and standard arrangement are given here.
import { createHistory } from "../../packages/core/src";
import { createElement, Fragment } from "react";
import { makeLayout, standardFourPanel, loadUiCore, ResetLayoutButton, VersionLabel, createOneUndo } from "../../packages/app-kit/src";

export async function makeHost(graph: Graph) {
  const core = await loadUiCore();
  const one = createOneUndo(core);
  return {
    layout: makeLayout(graph, core, { appId: "lighting-lab", standard: standardFourPanel }),
    toolbarExtra: createElement(Fragment, null, createElement(VersionLabel), createElement(ResetLayoutButton)),
    historyFor: (g: Graph, owner: string) => { const h = createHistory(g, { max: Infinity, onStep: one.onStep(owner) }); one.detach(owner); one.attach(owner, h); return h; },
    undoRedo: (redo: boolean) => { if (redo) one.redo(); else one.undo(); },
  };
}
