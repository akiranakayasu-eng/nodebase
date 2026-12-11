import { createRoot } from "react-dom/client";
import { Registry, createWorkerRunner, type Graph } from "../../../packages/core/src";
import { stdPlugin } from "../../../packages/std/src";
import { actuatorPlugin, actuatorJobs } from "../../../packages/actuator/src";
import { testlabPlugin, demoGraph } from "../../../packages/testlab/src";
import { App } from "../../../packages/ui/src";

// The shell is an app = a list of plugins. Add or remove plugins here.
const registry = new Registry();
registry.use(stdPlugin);
registry.use(actuatorPlugin);
registry.use(testlabPlugin);

// The test app starts with a graph that touches every feature (dummy sources, groups, probes, policy).
const graph: Graph = demoGraph();
// App-side addition (not in the neutral test lab): the actuator policy node.
graph.nodes.push({ id: "policy", type: "actuator.policy", pos: [740, 520], params: {} });
// Training runs in a Web Worker so progress streams and Cancel terminates it.
const runJobInWorker = createWorkerRunner(() => new Worker(new URL("./actuator.worker.ts", import.meta.url), { type: "module" }) as never);
const jobs = Object.fromEntries(Object.keys(actuatorJobs).map((id) => [id, runJobInWorker(id)]));
createRoot(document.getElementById("root")!).render(<App graph={graph} registry={registry} jobs={jobs as never} />);
