import { createRoot } from "react-dom/client";
import { Registry, createWorkerRunner, type Graph } from "../../../packages/core/src";
import { demoGraph } from "../../../packages/testlab/src";
import { App, pluginsOff, SubTabs } from "../../../packages/ui/src";
// The shell is app-neutral: the app it embeds is chosen by package.json "nodebaseApp" (aliased to "@app" in vite.config.ts).
import * as app from "@app";

// Component demo for the UI criteria (SubTabs): a box whose width the test sets, with a neighbour underneath to check that nothing moves.
if (location.hash === "#subtabs-demo") {
  const T = [{ id: "controls", ja: "操作", en: "Controls" }, { id: "stage", ja: "ステージ", en: "Stage" }, { id: "layout", ja: "配置", en: "Layout" }, { id: "show", ja: "ショー", en: "Show" }, { id: "scenes", ja: "シーン", en: "Scenes" }, { id: "safety", ja: "安全", en: "Safety" }];
  document.documentElement.dataset.theme ??= "dark"; document.body.style.margin = "0";
  createRoot(document.getElementById("root")!).render(<div className="nb-app" style={{ padding: 8 }}><div data-testid="demo-box" style={{ width: 600 }}><SubTabs tabs={T} storageKey="demo-subtab" ariaLabel="demo" /><div data-testid="demo-neighbour" style={{ marginTop: 4 }}>below</div></div></div>);
} else {
const registry = new Registry();
registry.useAll(app.plugins, pluginsOff());
const graph: Graph = demoGraph();
app.extend?.(graph);
const runJobInWorker = createWorkerRunner(() => app.spawnWorker() as never);
const jobs = Object.fromEntries(app.jobIds.map((id) => [id, runJobInWorker(id)]));
const host = await app.makeHost(graph);
createRoot(document.getElementById("root")!).render(<App graph={graph} registry={registry} jobs={jobs as never} layout={host.layout} toolbarExtra={host.toolbarExtra} historyFor={host.historyFor} undoRedo={host.undoRedo} />);
}
