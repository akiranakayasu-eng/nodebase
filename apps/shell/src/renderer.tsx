import { createRoot } from "react-dom/client";
import { Registry, createWorkerRunner, type Graph } from "../../../packages/core/src";
import { demoGraph } from "../../../packages/testlab/src";
import { App } from "../../../packages/ui/src";
// The shell is app-neutral: the app it embeds is chosen by package.json "nodebaseApp" (aliased to "@app" in vite.config.ts).
import * as app from "@app";

const registry = new Registry();
for (const p of app.plugins) registry.use(p);
const graph: Graph = demoGraph();
app.extend?.(graph);
const runJobInWorker = createWorkerRunner(() => app.spawnWorker() as never);
const jobs = Object.fromEntries(app.jobIds.map((id) => [id, runJobInWorker(id)]));
const host = await app.makeHost(graph);
createRoot(document.getElementById("root")!).render(<App graph={graph} registry={registry} jobs={jobs as never} layout={host.layout} toolbarExtra={host.toolbarExtra} historyFor={host.historyFor} undoRedo={host.undoRedo} />);
