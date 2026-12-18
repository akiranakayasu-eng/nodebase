import { createRoot } from "react-dom/client";
import { Registry, createWorkerRunner, type Graph } from "../../../packages/core/src";
import { demoGraph } from "../../../packages/testlab/src";
import { useState } from "react";
import { App, pluginsOff, SubTabs, FieldRow, TextField, MonoValue, StatusButton } from "../../../packages/ui/src";
// The shell is app-neutral: the app it embeds is chosen by package.json "nodebaseApp" (aliased to "@app" in vite.config.ts).
import * as app from "@app";

// Component demo for the UI criteria (SubTabs): a box whose width the test sets, with a neighbour underneath to check that nothing moves.
if (location.hash === "#subtabs-demo") {
  const T = [{ id: "controls", ja: "操作", en: "Controls" }, { id: "stage", ja: "ステージ", en: "Stage" }, { id: "layout", ja: "配置", en: "Layout" }, { id: "show", ja: "ショー", en: "Show" }, { id: "scenes", ja: "シーン", en: "Scenes" }, { id: "safety", ja: "安全", en: "Safety" }];
  document.documentElement.dataset.theme ??= "dark"; document.body.style.margin = "0";
  createRoot(document.getElementById("root")!).render(<div className="nb-app" style={{ padding: 8 }}><div data-testid="demo-box" style={{ width: 600 }}><SubTabs tabs={T} storageKey="demo-subtab" ariaLabel="demo" /><div data-testid="demo-neighbour" style={{ marginTop: 4 }}>below</div></div></div>);
} else if (location.hash === "#fields-demo") {
  // Demo for the FieldRow / TextField / MonoValue / StatusButton criteria: a connection form whose values change without moving anything.
  const Demo = () => { const [ip, setIp] = useState("192.168.0.10"), [n, setN] = useState(0), [ok, setOk] = useState(false);
    return <div className="nb-app" style={{ padding: 8, width: 560 }}><div data-testid="demo-form" style={{ display: "grid", gap: 4 }}>
      <FieldRow label="Destination IP" hint={<span data-testid="msg">{/^\d+\.\d+\.\d+\.\d+$/.test(ip) ? "" : "invalid"}</span>} testId="row-ip"><TextField value={ip} onCommit={setIp} mono width={12} invalid={!/^\d+\.\d+\.\d+\.\d+$/.test(ip)} testId="f-ip" ariaLabel="ip" /></FieldRow>
      <FieldRow label="Packets sent" testId="row-n"><MonoValue chars={8} testId="n">{n}</MonoValue><StatusButton variant="status" on={ok} testId="st" labels={["Connected", "Offline"]}>{ok ? "Connected" : "Offline"}</StatusButton></FieldRow>
      <FieldRow label="Port" testId="row-p"><StatusButton variant="toggle" on={ok} onClick={() => setOk(!ok)} testId="tg" labels={["Connected", "Offline"]}>{ok ? "Connected" : "Offline"}</StatusButton><button data-testid="inc" onClick={() => setN(n * 1000 + 7)}>+</button></FieldRow>
      <div data-testid="below">below</div></div></div>; };
  createRoot(document.getElementById("root")!).render(<Demo />);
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
