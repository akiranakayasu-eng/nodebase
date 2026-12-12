// アプリ側の設定: どのプラグインを組み込み、どのジョブを動かすか。基盤・シェルはここを知らない。
// App-side config: which plugins to embed and which jobs to run. The base and the shell do not know this file.
import type { Graph, Plugin } from "../../packages/core/src";
import { stdPlugin } from "../../packages/std/src";
import { actuatorPlugin, actuatorJobs } from "../../packages/actuator/src";
import { testlabPlugin } from "../../packages/testlab/src";

export const plugins: Plugin[] = [stdPlugin, actuatorPlugin, testlabPlugin];
export const jobIds: string[] = Object.keys(actuatorJobs);
/** Training runs in a Web Worker so progress streams and Cancel terminates it. */
export const spawnWorker = (): Worker => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
/** App-side additions to the neutral demo graph. */
export function extend(graph: Graph): void {
  graph.nodes.push({ id: "policy", type: "actuator.policy", pos: [740, 520], params: {} });
}

export { makeLayout } from "./ui-layout";
