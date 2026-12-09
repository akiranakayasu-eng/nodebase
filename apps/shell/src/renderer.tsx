import { createRoot } from "react-dom/client";
import { Registry, createWorkerRunner, type Graph } from "../../../packages/core/src";
import { stdPlugin } from "../../../packages/std/src";
import { actuatorPlugin, actuatorJobs } from "../../../packages/actuator/src";
import { App } from "../../../packages/ui/src";

// The shell is an app = a list of plugins. Add or remove plugins here.
const registry = new Registry();
registry.use(stdPlugin);
registry.use(actuatorPlugin);

const graph: Graph = {
  schemaVersion: 1, plugins: [{ id: "std", version: "0.0.1" }], groups: [], assets: [],
  nodes: [
    { id: "n", type: "std.const", pos: [40, 60], params: { value: 0, length: 8 } },
    { id: "s", type: "std.sine", pos: [260, 60], params: { freq: 0.5, spread: 1 } },
    { id: "c", type: "std.clamp", pos: [480, 60], params: { min: 0, max: 1 } },
    // The training panel's "Save policy" writes weights/sizes to the node with id "policy".
    { id: "policy", type: "actuator.policy", pos: [40, 260], params: {} },
  ],
  edges: [{ from: ["n", "out"], to: ["s", "in"] }, { from: ["s", "out"], to: ["c", "in"] }],
};
// Training runs in a Web Worker so progress streams and Cancel terminates it.
const runJobInWorker = createWorkerRunner(() => new Worker(new URL("./actuator.worker.ts", import.meta.url), { type: "module" }) as never);
const jobs = Object.fromEntries(Object.keys(actuatorJobs).map((id) => [id, runJobInWorker(id)]));
createRoot(document.getElementById("root")!).render(<App graph={graph} registry={registry} jobs={jobs as never} />);
