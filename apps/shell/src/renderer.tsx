import { createRoot } from "react-dom/client";
import { Registry, createWorkerRunner, type Graph } from "../../../packages/core/src";
import { demoGraph } from "../../../packages/testlab/src";
import { useState } from "react";
import { createHistory } from "../../../packages/core/src";
import { createToolRegistry, type AssistantTransport, type Block } from "../../../packages/assistant/src";
import { CueListPlayer } from "../../../packages/timeline-core/src";
import { HeatChart } from "../../../packages/ui/src/HeatChart";
import { cueListPanel, assistantPanel, App, pluginsOff, SubTabs, FieldRow, TextField, MonoValue, StatusButton } from "../../../packages/ui/src";
// The shell is app-neutral: the app it embeds is chosen by package.json "nodebaseApp" (aliased to "@app" in vite.config.ts).
import * as app from "@app";

// Component demo for the UI criteria (SubTabs): a box whose width the test sets, with a neighbour underneath to check that nothing moves.
if (location.hash === "#subtabs-demo") {
  const T = [{ id: "controls", ja: "操作", en: "Controls" }, { id: "stage", ja: "ステージ", en: "Stage" }, { id: "layout", ja: "配置", en: "Layout" }, { id: "show", ja: "ショー", en: "Show" }, { id: "scenes", ja: "シーン", en: "Scenes" }, { id: "safety", ja: "安全", en: "Safety" }];
  document.documentElement.dataset.theme ??= "dark"; document.body.style.margin = "0";
  createRoot(document.getElementById("root")!).render(<div className="nb-app" style={{ padding: 8 }}><div data-testid="demo-box" style={{ width: 600 }}><SubTabs tabs={T} storageKey="demo-subtab" ariaLabel="demo" /><div data-testid="demo-neighbour" style={{ marginTop: 4 }}>below</div></div></div>);
} else if (location.hash === "#heat-demo") {
  // Demo for HEATSTABLE: 100 channels, a 100-row window; the test pushes rows (window.__push) and reads the canvas.
  const rows: Float32Array[] = []; const Demo = () => { const [, bump] = useState(0); (window as unknown as { __push: (v: number) => void }).__push = (peak: number) => { const r = new Float32Array(100); for (let k = 0; k < 100; k++) r[k] = Math.abs(Math.sin(rows.length * 0.2 + k * 0.1)) * peak; rows.push(r); bump((x) => x + 1); };
    return <div className="nb-app" style={{ position: "relative", width: 400, height: 240, display: "flex" }}><HeatChart rows={rows} span={100} /></div>; };
  createRoot(document.getElementById("root")!).render(<Demo />);
} else if (location.hash === "#cuelist-demo") {
  // Demo for the CUELIST criterion: a cue list over three Looks; the values it outputs are shown so a test can read them.
  const looks: Record<string, Record<string, number>> = { dark: { "f1.dim": 0, "f1.r": 0 }, warm: { "f1.dim": 0.8, "f1.r": 1 }, blue: { "f1.dim": 1, "f1.r": 0 } };
  const player = new CueListPlayer([{ id: "q1", name: "Preset", ref: "dark", fade: 0 }, { id: "q2", name: "Warm up", ref: "warm", fade: 2 }, { id: "q3", name: "Blue", ref: "blue", fade: 1, follow: 0.5 }, { id: "q4", name: "End", ref: "dark", fade: 3 }], (r) => looks[r] ?? {});
  (window as unknown as { __cue: unknown }).__cue = player; setInterval(() => { player.advance(0.1); document.getElementById("vals")!.textContent = JSON.stringify(player.values()); }, 100);
  const def = cueListPanel({ player, looks: () => Object.keys(looks).map((k) => ({ id: k, name: k })), onChange: () => { (window as unknown as { __saved: number }).__saved = ((window as unknown as { __saved?: number }).__saved ?? 0) + 1; } });
  document.getElementById("root")!.innerHTML = '<div class="nb-app" style="position:relative;width:640px;height:380px;margin:8px"><div id="box" data-testid="demo-box" style="position:absolute;inset:0"></div></div><pre id="vals" data-testid="vals"></pre>';
  def.mount(document.getElementById("box"), { getGraph: () => ({}), getOutput: () => undefined, send: () => {}, on: () => () => {} } as never);
} else if (location.hash === "#assistant-demo") {
  // Demo for the AssistantPanel criterion: scripted transport (no network), a tiny document, a fake key store and a "device" tool that only logs.
  document.body.style.margin = "0";
  const doc: Graph = { schemaVersion: 1, plugins: [], nodes: [], edges: [], groups: [], assets: [] }; const hist = createHistory(doc); const reg = createToolRegistry(); const sent: string[] = []; (window as unknown as { __sent: string[] }).__sent = sent;
  reg.register({ id: "doc.add", ja: "ノードを足す", en: "Add nodes", description: "Add n nodes", schema: { type: "object", properties: { n: { type: "integer", minimum: 1, maximum: 5 } }, required: ["n"] }, risk: "edit", run: (a) => { for (let i = 0; i < (a.n as number); i++) hist.addNode({ type: "x", id: `n${doc.nodes.length}`, params: {}, pos: [0, 0] } as never); return { ok: true }; } });
  reg.register({ id: "dev.send", ja: "機器へ送る", en: "Send to the device", description: "Send", schema: { type: "object", properties: { v: { type: "number" } }, required: ["v"] }, risk: "device", run: (a, c) => { sent.push(`v=${a.v} dry=${c.dryRun}`); return { ok: true }; } });
  let turn = 0; const transport: AssistantTransport = { async send(req) { const last = req.messages.at(-1)!; const prompt = typeof last.content === "string" ? last.content : ""; if (typeof last.content !== "string") return { content: [{ type: "text", text: "done" }], stop_reason: "end_turn" };
    const use = (name: string, input: Record<string, unknown>): Block[] => [{ type: "tool_use", id: `t${++turn}`, name, input }]; return { content: /add/.test(prompt) ? use("doc_add", { n: 2 }) : /send/.test(prompt) ? use("dev_send", { v: 7 }) : [{ type: "text", text: "ok" }], stop_reason: "tool_use" }; } };
  let key: string | null = null;
  const def = assistantPanel({ registry: reg, transport, batch: (l, f) => hist.batchAsync(l, f), undo: () => hist.undo(), getDryRun: () => true, mode: () => "preview", modelName: () => "claude-demo", keyStore: { has: async () => key !== null, set: async (k) => { key = k; (window as unknown as { __key: string | null }).__key = k; }, clear: async () => { key = null; } } });
  const host = document.getElementById("root")!; host.innerHTML = '<div class="nb-app" style="position:relative;width:420px;height:520px;margin:8px"><div id="box" data-testid="demo-box" style="position:absolute;inset:0"></div></div><div id="nodes" data-testid="demo-nodes"></div>';
  def.mount(document.getElementById("box"), { getGraph: () => doc, getOutput: () => undefined, send: () => {}, on: () => () => {} } as never); setInterval(() => { document.getElementById("nodes")!.textContent = `nodes=${doc.nodes.length}`; }, 50);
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
