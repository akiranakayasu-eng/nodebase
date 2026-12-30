import { attachViewport3D } from "../../../packages/ui-model/src";
import { createRoot } from "react-dom/client";
import { Registry, createWorkerRunner, type Graph } from "../../../packages/core/src";
import { demoGraph } from "../../../packages/testlab/src";
import { useEffect, useRef, useState } from "react";
import { createHistory } from "../../../packages/core/src";
import { createToolRegistry, type AssistantTransport, type Block } from "../../../packages/assistant/src";
import { domShelf, domEmptyNote, domParamRow, domNumberRow, OutputView, createOutputController, registerStopHook, runStopHooks } from "../../../packages/ui/src";
import { createDemoRunner, DEMO_SCHEMA } from "../../../packages/demo/src";
import { CueListPlayer, Player, createPlayerClock, timelineValuePlugin, type Composition } from "../../../packages/timeline-core/src";
import { TimelinePanel, registerValueSteps, type DocumentOptions } from "../../../packages/ui/src";
import { HeatChart } from "../../../packages/ui/src/HeatChart";
import { GraphEditor } from "../../../packages/ui/src/GraphEditor";
import { domPictureView } from "../../../packages/ui/src/domPicture";
import { registerCommand, runCommand, notifyCommands, commandItems, showContextMenu } from "../../../packages/ui/src/commands";
import { IconButton } from "../../../packages/ui/src/Controls";
import { ChoiceButton, Section, ToggleButton } from "../../../packages/ui/src/Controls";
import { domSection } from "../../../packages/ui/src/domWidgets";
import { NumberBox } from "../../../packages/ui/src/NumberBox";
import { themes, tokens, colourAliases } from "../../../packages/ui/src/theme";
import { registerInputSection, notifyInputSections, registerCameraAnalysis, notifyCameraAnalyses, sensePanel, senseNodeTypes, senseState, bodyPanel, bodyNodeTypes, bodyState } from "../../../packages/ui/src";
import { ColorPicker } from "../../../packages/ui/src/ColorPicker";
import { WorkspaceBar, registerWorkspaces, StatusButton as SB } from "../../../packages/ui/src";
import { installAssistant, TopBar, installAppDemo, type AppDemoConfig, DemoOverlay, createDomDemoHost, timelinePanel, graphPanel, cueListPanel, CueStatus, assistantPanel, SliderNumber, PointFigure, MapTable, App, pluginsOff, SubTabs, FieldRow, TextField, MonoValue, StatusButton, domOverlayMenu } from "../../../packages/ui/src";
// The shell is app-neutral: the app it embeds is chosen by package.json "nodebaseApp" (aliased to "@app" in vite.config.ts).
import * as app from "@app";
/** An export the app config may leave out. Read by a variable key so the bundler does not warn about a missing export (and a config without it still builds). */
const appOpt = (k: string): unknown => (app as unknown as Record<string, unknown>)[k];

// Component demo for the UI criteria (SubTabs): a box whose width the test sets, with a neighbour underneath to check that nothing moves.
if (location.hash.startsWith("#hdr-keep=")) {
  // Test route for the Header's `keepSpace`: 0 = every button, 1 = Step hidden, 2 = Step hidden but keeping its place; 3 = with an app demo (Help > Learn); 4 = plain; 5 = an app-set order.
  const v = location.hash.slice(10); document.documentElement.dataset.theme ??= "dark"; document.body.style.margin = "0";
  if (v === "3" || v === "4") { const bi = (t: string) => ({ en: t, ja: `日本語 ${t}` }); installAppDemo({ catalog: { tools: [], testids: ["header-run"] }, async callTool() { return { ok: true }; }, async snapshot() { return 0; }, async restore() {}, scenarios: [{ id: "tour", scenario: { schema: DEMO_SCHEMA, id: "tour", title: bi("Tour"), chapters: [{ id: "c1", title: bi("c1"), steps: [{ id: "a", depth: 1, say: bi("The Run button."), target: { testid: "header-run" }, hold: 300 }] }] } as never }] }); }
  const options = v === "0" || v === "3" ? {} : v === "4" ? {} : v === "5" ? { layout: { order: ["mode", "stop", "run", "step"], groups: [["stop", "run", "step"]] } } : v === "1" ? { hide: ["step"] } : { hide: ["step"], keepSpace: ["step"] };
  const hs = v === "5" ? Object.entries({ ...tokens, ...colourAliases, ...themes.dark }).reduce((a, [k, x]) => ({ ...a, [k]: x }), {} as Record<string, string>) : {};
  createRoot(document.getElementById("root")!).render(<div className="nb-app" style={{ width: 1200, ...hs } as React.CSSProperties}><TopBar options={options} onStep={() => {}} host={{ send() {} } as never} mode="sim" theme="dark" running={false} onToggle={() => {}} onStopAll={() => {}} /></div>);
} else if (location.hash === "#maptable-demo") {
  // Demo for the MAPTABLE criterion: a point figure and its table, with switches for the live values and the empty figure.
  document.documentElement.dataset.theme ??= "dark"; document.body.style.margin = "0";
  const Demo = () => { const base = { a: { source: "p1", on: true, offset: 0, gain: 1 }, b: { source: "p2", on: true, offset: 0, gain: 1 } }, [m, setM] = useState<Record<string, typeof base.a>>(base), [sel, setSel] = useState(0), [live, setLive] = useState(0), [pic, setPic] = useState<unknown>(null);
    (window as unknown as { __mapPicture: (on: boolean) => void }).__mapPicture = (on) => { const c = Object.assign(document.createElement("canvas"), { width: 160, height: 120, videoWidth: 160, videoHeight: 120 }), g = c.getContext("2d")!; g.fillStyle = getComputedStyle(document.querySelector(".nb-app")!).getPropertyValue("--nb-accent"); g.fillRect(0, 0, 80, 120); setPic(on ? c : null); };
    (window as unknown as { __mapLive: (n: number) => void }).__mapLive = setLive; const ids = Object.keys(m);
    return <div className="nb-app" style={{ ...tokens, ...colourAliases, ...themes.dark, padding: 8, width: 380, background: "var(--nb-panel)", color: "var(--nb-fg)", font: "var(--nb-font-ui, 13px sans-serif)" } as Record<string, string | number>}><PointFigure label="figure" empty="何もない / nothing" points={live < 0 ? [] : [[0.2, 0.8], [0.5, 0.4], [0.8, 0.2]]} links={[[0, 1], [1, 2]]} names={{ 0: "A", 1: "B" }} selected={sel} lit={[sel, sel + 1]} off={live === 104 ? [2] : []} aspect={pic ? 4 / 3 : 1} picture={() => pic} onPick={setSel} />
      <MapTable unit="°" rows={ids.map((id, i) => ({ id, name: `とても長い関節の名前 / A long target name ${i}`, defaultSource: `p${i + 1}`, value: live < 0 ? null : live, ...m[id] }))} sources={[{ value: "p1", label: "1" }, { value: "p2", label: "A source with a long name" }]} selected={ids[sel]} onSelect={(id) => setSel(ids.indexOf(id))} onChange={(id, x) => setM({ ...m, [id]: { ...m[id], ...x } })} onReset={(id) => setM({ ...m, [id]: base[id as "a"] })} /><div data-testid="below">below</div></div>; };
  createRoot(document.getElementById("root")!).render(<Demo />);
} else if (location.hash === "#menuaim-demo") {
  // Demo for the MENUAIM criterion: an overlay menu whose sub-menus open to its left, and a right-click menu whose submenu opens to its right.
  const Demo = () => { const at = useRef<HTMLDivElement>(null);
    useEffect(() => { const make = (testId: string, align?: "left" | "right") => domOverlayMenu({ testId, align, onChange() {}, groups: ["a", "b", "c", "d"].map((id) => ({ id, en: `Group ${id}`, ja: `組 ${id}` })), items: ["a", "b", "c", "d"].flatMap((g) => Array.from({ length: 8 }, (_, i) => ({ id: `${g}${i}`, en: `Row ${g}${i}`, ja: `行 ${g}${i}`, on: false, group: g }))) });
      const m = [make("ov"), make("ovl", "left"), make("ovn", "left")]; m.forEach((x, i) => at.current!.querySelector(`[data-at="${i}"]`)!.append(x.el)); return () => m.forEach((x) => x.dispose()); }, []);
    const kids = (g: string) => Array.from({ length: 8 }, (_, i) => ({ id: `${g}${i}`, label: `Row ${g}${i}`, run() {} }));
    return <div className="nb-app" style={{ position: "relative", width: 800, height: 500 }}><div ref={at}><div data-at="0" style={{ position: "absolute", right: 0, top: 0 }} /><div data-at="1" style={{ position: "absolute", left: 220, top: 0 }} />
        <div data-testid="narrow" style={{ position: "absolute", left: 0, top: 220, width: 170, height: 280, overflow: "hidden" }}><div data-at="2" /></div></div>
      <div data-testid="rc" style={{ position: "absolute", left: 0, top: 0, width: 200, height: 200 }} onContextMenu={(e) => showContextMenu(e.nativeEvent, [{ id: "a", label: "Group a", run() {}, children: kids("a") }, { id: "b", label: "Group b", run() {}, children: kids("b") }, { id: "plain", label: "A plain row", run() {} }, { id: "c", label: "Group c", run() {}, children: kids("c") }])} /></div>; };
  createRoot(document.getElementById("root")!).render(<Demo />);
} else if (location.hash === "#subtabs-demo") {
  const T = [{ id: "controls", ja: "操作", en: "Controls" }, { id: "stage", ja: "ステージ", en: "Stage" }, { id: "layout", ja: "配置", en: "Layout" }, { id: "show", ja: "ショー", en: "Show" }, { id: "scenes", ja: "シーン", en: "Scenes" }, { id: "safety", ja: "安全", en: "Safety" }];
  document.documentElement.dataset.theme ??= "dark"; document.body.style.margin = "0";
  createRoot(document.getElementById("root")!).render(<div className="nb-app" style={{ padding: 8 }}><div data-testid="demo-box" style={{ width: 600 }}><SubTabs tabs={T} storageKey="demo-subtab" ariaLabel="demo" /><div data-testid="demo-neighbour" style={{ marginTop: 4 }}>below</div></div></div>);
} else if (location.hash === "#demo-run") {
  // Demo for the DEMOOVERLAY criterion: a small page, a scenario, the runner and the overlay.
  document.documentElement.dataset.theme ??= "dark"; document.body.style.margin = "0";
  const th = "dark"; const tstyle = Object.entries({ ...tokens, ...colourAliases, ...themes[th] }).reduce((a, [k, v]) => ({ ...a, [k]: v }), {} as Record<string, string>);
  const state = { n: 0 }; const bi = (t: string) => ({ en: t, ja: `日本語 ${t}` }); let deviceCalls = 0;
  const host = createDomDemoHost({ frameMs: 0,
    async callTool(id, args) { if (id.startsWith("dev")) deviceCalls++; if (id === "inc") { state.n += Number(args.by ?? 1); return { ok: true }; } if (id === "get") return { ok: true, result: { n: state.n } }; return { ok: false, reason: "unknown tool " + id }; },
    async snapshot() { return state.n; }, async restore(t) { state.n = t as number; render(); } });
  const scenario = { schema: DEMO_SCHEMA, id: "page", title: bi("page"), chapters: [
    { id: "one", title: bi("one"), steps: [
      { id: "s1", depth: 1, say: bi("This is the counter."), target: { testid: "demo-count" }, hold: 700 },
      { id: "s2", depth: 2, say: bi("Press plus."), target: { testid: "demo-plus" }, do: { ui: "click" as const, testid: "demo-plus" }, expect: { tool: "get", path: "n", equals: 1 }, hold: 50 },
      { id: "s3", depth: 3, say: bi("Add five by the tool."), note: bi("Provisional values"), do: { tool: "inc", args: { by: 5 } }, wait: { frames: 2 }, expect: { tool: "get", path: "n", equals: 6 }, hold: 50 } ] },
    { id: "two", title: bi("two"), steps: [{ id: "s4", depth: 1, say: bi("Never pressed."), mode: "point" as const, target: { testid: "demo-guard" }, hold: 50 }] } ] };
  const runner = createDemoRunner(scenario as never, host, { depth: 2 }); let current = runner; (window as unknown as { __demo: unknown }).__demo = { runner, state };
  // Contract of tools/demo-check (apps/shell/scripts/demo-check.mjs): every app route that has a scenario lists it here.
  (window as unknown as { __demoCheck: unknown }).__demoCheck = { scenarios: [{ id: "page", scenario, make: (depth: 1 | 2 | 3, lang: "en" | "ja") => createDemoRunner(scenario as never, host, { depth, lang }), reset: () => { state.n = 0; render(); }, show: (r: typeof runner) => { current = r; render(); } }], deviceCalls: () => deviceCalls, catalog: { tools: ["inc", "get"], testids: ["demo-plus", "demo-count", "demo-guard", "demo-after"] } };
  const root = createRoot(document.getElementById("root")!);
  const render = () => root.render(<div className="nb-app" style={{ ...tstyle, colorScheme: th, background: "var(--nb-bg)", color: "var(--nb-fg)", minHeight: "100vh", padding: 16 }}><div data-testid="demo-page" style={{ display: "flex", gap: 12, alignItems: "center" }}>
    <span data-testid="demo-count" style={{ display: "inline-block", width: "4rem", fontVariantNumeric: "tabular-nums" }}>{state.n}</span><button data-testid="demo-plus" onClick={() => { state.n++; render(); }}>+</button><button data-testid="demo-guard" onClick={() => { (window as unknown as { __guard: number }).__guard = ((window as unknown as { __guard?: number }).__guard ?? 0) + 1; }}>Connect</button><span data-testid="demo-after">after</span></div><DemoOverlay runner={current} /></div>);
  render(); runner.subscribe(() => render()); setInterval(render, 100);
} else if (location.hash.startsWith("#app-demo")) {
  // Demo for the APPDEMO criterion: an "app" that carries the auto demo the official way (installAppDemo from its config), on a counter page.
  document.documentElement.dataset.theme ??= "dark"; document.body.style.margin = "0";
  const th = "dark"; const tstyle = Object.entries({ ...tokens, ...colourAliases, ...themes[th] }).reduce((a, [k, v]) => ({ ...a, [k]: v }), {} as Record<string, string>);
  const st = { n: 0 }; const bi = (t: string) => ({ en: t, ja: `日本語 ${t}` }); let sends = 0;
  const root = createRoot(document.getElementById("root")!); const render = () => root.render(<div className="nb-app" style={{ ...tstyle, colorScheme: th, background: "var(--nb-bg)", color: "var(--nb-fg)", minHeight: "100vh", padding: 16 }}><div style={{ display: "flex", gap: 12, alignItems: "center" }}>
    <span data-testid="ad-count" style={{ display: "inline-block", width: "4rem", fontVariantNumeric: "tabular-nums" }}>{st.n}</span><button data-testid="ad-plus" onClick={() => { st.n++; render(); }}>+</button><span data-testid="ad-sends">{sends}</span></div></div>);
  render();
  const cfg: AppDemoConfig = { catalog: { tools: ["add", "get", "send"], testids: ["ad-count", "ad-plus", "ad-sends"] }, deviceTools: ["send"],
    async callTool(id, args) { if (id === "add") { st.n += Number(args.by ?? 1); render(); return { ok: true }; } if (id === "get") return { ok: true, result: { n: st.n } }; if (id === "send") { sends++; return { ok: true }; } return { ok: false, reason: "unknown tool " + id }; },
    async snapshot() { return st.n; }, async restore(t) { st.n = t as number; render(); }, onOpen: () => { st.n = 0; render(); },
    scenarios: [{ id: "counter", scenario: { schema: DEMO_SCHEMA, id: "counter", title: bi("counter"), chapters: [{ id: "c1", title: bi("c1"), steps: [
      { id: "a", depth: 1, say: bi("The counter."), target: { testid: "ad-count" }, hold: 400 }, { id: "b", depth: 2, say: bi("Press plus."), target: { testid: "ad-plus" }, do: { ui: "click" as const, testid: "ad-plus" }, expect: { tool: "get", path: "n", equals: 1 }, hold: 50 },
      { id: "c", depth: 3, say: bi("Add four."), do: { tool: "add", args: { by: 4 } }, expect: { tool: "get", path: "n", equals: 5 }, hold: 50 }] }] } as never }] };
  (window as unknown as { __appdemo: unknown }).__appdemo = { sends: () => sends, count: () => st.n };
  installAppDemo(cfg);
} else if (location.hash === "#numbox-demo") {
  // Demo for the NUMRESET criterion: number boxes with a default value, in a row with neighbours that must not move.
  document.documentElement.dataset.theme ??= "dark"; document.body.style.margin = "0";
  const th = "dark"; const tstyle = Object.entries({ ...tokens, ...colourAliases, ...themes[th] }).reduce((a, [k, v]) => ({ ...a, [k]: v }), {} as Record<string, string>);
  const Demo = () => { const [a, setA] = useState(0.5); const [b, setB] = useState(10); const [c, setC] = useState(50); return <div className="nb-app" style={{ ...tstyle, colorScheme: th, background: "var(--nb-bg)", color: "var(--nb-fg)", padding: 8, width: 360 }}><div data-testid="demo-box" style={{ display: "grid", gap: 4 }}>
    <div style={{ display: "grid", gridTemplateColumns: "6rem 1fr", alignItems: "center" }}><span>level</span><NumberBox name="level" value={a} defaultValue={0.5} min={0} max={1} onCommit={setA} testId="nb-a" /></div>
    <div style={{ display: "grid", gridTemplateColumns: "6rem 1fr", alignItems: "center" }}><span>count</span><NumberBox name="count" value={b} defaultValue={10} onCommit={setB} testId="nb-b" /></div>
    <div style={{ display: "grid", gridTemplateColumns: "6rem 1fr", alignItems: "center" }}><span>gain</span><SliderNumber name="gain" value={c} defaultValue={50} min={0} max={100} step={1} onCommit={setC} testId="sn-c" /></div>
    <div data-testid="below">below</div></div></div>; };
  createRoot(document.getElementById("root")!).render(<Demo />);
} else if (location.hash === "#heat-demo") {
  // Demo for HEATSTABLE: 100 channels, a 100-row window; the test pushes rows (window.__push) and reads the canvas.
  const rows: Float32Array[] = []; const Demo = () => { const [, bump] = useState(0); (window as unknown as { __push: (v: number) => void }).__push = (peak: number) => { const r = new Float32Array(100); for (let k = 0; k < 100; k++) r[k] = Math.abs(Math.sin(rows.length * 0.2 + k * 0.1)) * peak; rows.push(r); bump((x) => x + 1); };
    return <div className="nb-app" style={{ position: "relative", width: 400, height: 240, display: "flex" }}><HeatChart rows={rows} span={100} /></div>; };
  createRoot(document.getElementById("root")!).render(<Demo />);
} else if (location.hash === "#sense-demo" || location.hash === "#sense-demo-tabs") {
  // Demo for the SENSE criterion: the Inputs panel in a fixed box; window.__senseNodes() reads what the nodes would output.
  const th = "dark"; const tstyle = Object.entries({ ...tokens, ...colourAliases, ...themes[th] }).reduce((a, [k, v]) => ({ ...a, [k]: v }), {} as Record<string, string>);
  // A plugin's own section in the Inputs panel (INPUTSEC criterion): a value that changes, and one that can be hidden.
  { const w = window as unknown as { __secval: number; __sechide: boolean; __secadd: () => void }; w.__secval = 0; w.__sechide = false; (w as unknown as { __secnotify: () => void }).__secnotify = notifyInputSections; w.__secadd = () => { registerInputSection({ id: "extra", ja: "追加", en: "Extra", order: 10, visible: () => !w.__sechide, status: () => (w.__secval > 5 ? "active" : "on"), render: () => <div style={{ display: "grid", gridTemplateColumns: "5.5rem 1fr", alignItems: "center", minHeight: "var(--nb-ctl-h)" }}><span>Value</span><MonoValue chars={8} testId="sec-value">{String(w.__secval)}</MonoValue></div> }); }; if (location.search.includes("sec")) w.__secadd(); setInterval(() => { w.__secval++; }, 100); }
  // A plugin's own analysis row in the Camera tab (CAMTAB criterion): its own On/Off and a one-line state, no camera of its own.
  if (location.search.includes("cam")) { const w = window as unknown as { __camon: boolean; __camnotify: () => void }; w.__camon = false; w.__camnotify = notifyCameraAnalyses; registerCameraAnalysis({ id: "fake", ja: "試験", en: "Test", order: 10, on: () => w.__camon, setOn: (on) => { w.__camon = on; notifyCameraAnalyses(); }, status: () => (w.__camon ? "running" : "stopped"), render: () => <MonoValue chars={8} testId="cam-fake-detail">detail</MonoValue>, active: () => w.__camon }); }
  const def = sensePanel({ tabs: location.hash.endsWith("-tabs") }); document.getElementById("root")!.innerHTML = '<div class="nb-app" id="wrap" style="position:relative;width:420px;height:640px;background:var(--nb-bg);color:var(--nb-fg);font-family:system-ui,sans-serif"><div id="box" data-testid="demo-box" style="position:absolute;inset:0"></div></div>';
  const wrap = document.getElementById("wrap")!; Object.entries(tstyle).forEach(([k, v]) => wrap.style.setProperty(k, v)); wrap.style.colorScheme = th;
  def.mount(document.getElementById("box"), { getGraph: () => ({}), getOutput: () => undefined, send: () => {}, on: () => () => {} } as never);
  (window as unknown as Record<string, unknown>).__senseNodes = () => Object.fromEntries(senseNodeTypes.map((n) => { const o: Record<string, Float32Array> = {}; n.evaluate({ outputs: o, inputs: {}, params: {} } as never); return [n.type, Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Array.from(v)]))]; }));
  (window as unknown as Record<string, unknown>).__sense = () => senseState();
} else if (location.hash === "#cmd-demo") {
  // Demo for the CMD criterion: two commands in a "Demo" menu, a right-click area and an icon button; window.nodebaseMenu is a stub that records the menu model the OS would get.
  const th = "dark"; const tstyle = Object.entries({ ...tokens, ...colourAliases, ...themes[th] }).reduce((a, [k, v]) => ({ ...a, [k]: v }), {} as Record<string, string>);
  const w = window as unknown as { __menuModel: unknown; __menuRun: (id: string) => void; __ran: string[]; __on: boolean; nodebaseMenu: unknown };
  w.__ran = []; w.__on = false; let runCb: (id: string) => void = () => {}; w.nodebaseMenu = { set: (m: unknown) => { w.__menuModel = m; }, onRun: (cb: (id: string) => void) => { runCb = cb; } }; w.__menuRun = (id) => runCb(id);
  registerCommand({ id: "demo.add", menu: "Demo", group: 0, ja: "足す", en: "Add", accelerator: "CmdOrCtrl+Shift+A", run: () => { w.__ran.push("add"); } });
  registerCommand({ id: "demo.remove", menu: "Demo", group: 1, ja: "消す", en: "Remove", enabled: () => w.__on, run: () => { w.__ran.push("remove"); } });
  registerCommand({ id: "demo.mode", menu: "Demo", group: 1, ja: "モード", en: "Mode", checked: () => w.__on, run: () => { w.__on = !w.__on; notifyCommands(); } });
  document.getElementById("root")!.innerHTML = '<div class="nb-app" id="wrap" style="position:relative;width:420px;height:300px;background:var(--nb-bg);color:var(--nb-fg);font-family:system-ui,sans-serif;padding:20px"><div id="ib"></div><div id="rc" data-testid="cmd-area" style="margin-top:12px;width:300px;height:120px;border:1px solid var(--nb-line)">right-click here</div></div>';
  const wrap = document.getElementById("wrap")!; Object.entries(tstyle).forEach(([k, v]) => wrap.style.setProperty(k, v));
  createRoot(document.getElementById("ib")!).render(<IconButton icon="＋" label="Add" testId="cmd-icon" onClick={() => runCommand("demo.add")} />);
  document.getElementById("rc")!.addEventListener("contextmenu", (e) => showContextMenu(e, commandItems(["demo.add", null, "demo.remove", "demo.mode"]), "Demo"));
  notifyCommands();
} else if (location.hash === "#choice-demo") {
  // Demo for the CHOICETICK criterion: one choice list (pull-down) with three options.
  const th = "dark"; const tstyle = Object.entries({ ...tokens, ...colourAliases, ...themes[th] }).reduce((a, [k, v]) => ({ ...a, [k]: v }), {} as Record<string, string>);
  document.getElementById("root")!.innerHTML = '<div class="nb-app" id="wrap" style="position:relative;width:400px;height:300px;background:var(--nb-bg);color:var(--nb-fg);font-family:system-ui,sans-serif;padding:20px"><div id="ch"></div></div>';
  const wrap = document.getElementById("wrap")!; Object.entries(tstyle).forEach(([k, v]) => wrap.style.setProperty(k, v));
  const ChoiceDemo = () => { const [v, setV] = useState("a"); return <ChoiceButton testId="choice-demo" value={v} onChange={(x) => setV(String(x))} options={[{ value: "a", label: "Show order" }, { value: "b", label: "Vortex" }, { value: "c", label: "Wave" }]} />; };
  const WideDemo = () => <div className="wd" style={{ display: "flex", flexDirection: "column", width: 360, marginTop: 12 }}><style>{".wd>span{display:flex;width:100%}.wd button{width:100%}"}</style><ChoiceButton testId="choice-wide" value="a" onChange={() => {}} options={[{ value: "a", label: "Show order" }, { value: "b", label: "Vortex" }]} /></div>;
  createRoot(document.getElementById("ch")!).render(<><ChoiceDemo /><WideDemo /></>);
} else if (location.hash === "#section-demo") {
  // Demo for the SECTION criterion: a closable section (React) and one built from plain DOM, each with two toggles inside, under a fixed row.
  const th = "dark"; const tstyle = Object.entries({ ...tokens, ...colourAliases, ...themes[th] }).reduce((a, [k, v]) => ({ ...a, [k]: v }), {} as Record<string, string>);
  document.getElementById("root")!.innerHTML = '<div class="nb-app" id="wrap" style="position:relative;width:420px;height:420px;background:var(--nb-bg);color:var(--nb-fg);font-family:system-ui,sans-serif;padding:20px"><div id="sx"></div><div id="sd" style="margin-top:12px"></div></div>';
  const wrap = document.getElementById("wrap")!; Object.entries(tstyle).forEach(([k, v]) => wrap.style.setProperty(k, v));
  createRoot(document.getElementById("sx")!).render(<Section title="Reactions" testId="sec-react"><ToggleButton on={false} onToggle={() => {}} testId="sec-t1">Beat → pattern</ToggleButton><br /><ToggleButton on onToggle={() => {}} testId="sec-t2">Move → vortex</ToggleButton></Section>);
  const ds = domSection({ title: "Reactions (DOM)", open: true, testId: "sec-dom" }); document.getElementById("sd")!.append(ds.el);
  const bt = document.createElement("div"); bt.dataset.testid = "sec-dom-body-item"; bt.textContent = "Body item"; bt.style.cssText = "height:24px"; ds.body.append(bt);
} else if (location.hash.startsWith("#view-aspect")) {
  // Demo for the VIEWASPECT criterion: the shared 3D views (Swarm, Stage) in a box whose width and height the test changes independently; the bitmap must keep the box's aspect.
  const th = "dark"; const tstyle = Object.entries({ ...tokens, ...colourAliases, ...themes[th] }).reduce((a, [k, v]) => ({ ...a, [k]: v }), {} as Record<string, string>);
  document.getElementById("root")!.innerHTML = '<div class="nb-app" id="wrap" style="position:relative;width:900px;height:700px;background:var(--nb-bg)"><div id="va-swarm" data-testid="va-swarm" style="position:absolute;left:0;top:0;width:420px;height:300px;overflow:hidden"></div><div id="va-stage" data-testid="va-stage" style="position:absolute;left:440px;top:0;width:420px;height:300px;overflow:hidden"></div></div>';
  const wrap = document.getElementById("wrap")!; Object.entries(tstyle).forEach(([k, v]) => wrap.style.setProperty(k, v));
  const stubApi = { getGraph: () => ({ nodes: [], edges: [] }), getOutput: () => undefined, send: () => {}, on: () => () => {}, setParam: () => {}, select: () => {}, getSelection: () => [] } as never;
  const vaPanels = (appOpt("viewAspectPanels") as (() => { mount(el: unknown, api: unknown): void }[]) | undefined)?.() ?? [];
  vaPanels.forEach((pd, i) => pd.mount(document.getElementById(i === 0 ? "va-swarm" : "va-stage"), stubApi));
} else if (location.hash === "#picture-demo") {
  // Demo for the PICTUREOPS criterion: a 2D picture view (domPictureView) in a box next to a neighbour that must never move.
  const th = "dark"; const tstyle = Object.entries({ ...tokens, ...colourAliases, ...themes[th] }).reduce((a, [k, v]) => ({ ...a, [k]: v }), {} as Record<string, string>);
  document.getElementById("root")!.innerHTML = '<div class="nb-app" id="wrap" style="position:relative;width:700px;height:420px;background:var(--nb-bg);color:var(--nb-fg)"><div id="pv" data-testid="pv" style="position:absolute;left:0;top:0;width:420px;height:300px"></div><button data-testid="pv-neighbour" style="position:absolute;left:440px;top:10px;height:24px">Neighbour</button></div>';
  const wrap = document.getElementById("wrap")!; Object.entries(tstyle).forEach(([k, v]) => wrap.style.setProperty(k, v));
  const pic = domPictureView(document.getElementById("pv")!, { bounds: { x0: 0, y0: 0, x1: 200, y1: 220 } });
  const ns = "http://www.w3.org/2000/svg"; const r = document.createElementNS(ns, "rect"); r.setAttribute("x", "20"); r.setAttribute("y", "20"); r.setAttribute("width", "160"); r.setAttribute("height", "180"); r.setAttribute("fill", "none"); r.setAttribute("stroke", "currentColor"); r.setAttribute("data-testid", "pv-rect"); pic.world.appendChild(r);
  (window as unknown as Record<string, unknown>).__pic = pic;
} else if (location.hash === "#graph-demo") {
  // Demo for the GRAPHZOOM criterion: the curve editor in a box next to a neighbour that must never move.
  const th = "dark"; const tstyle = Object.entries({ ...tokens, ...colourAliases, ...themes[th] }).reduce((a, [k, v]) => ({ ...a, [k]: v }), {} as Record<string, string>);
  const tr0 = { id: "a", kind: "value", name: "a", keys: [{ t: 0, v: 0, interp: "linear" }, { t: 2, v: 10, interp: "linear" }, { t: 4, v: 2, interp: "linear" }] } as never;
  createRoot(document.getElementById("root")!).render(<div className="nb-app" style={{ ...tstyle, colorScheme: th, background: "var(--nb-bg)", color: "var(--nb-fg)", width: 600, padding: 8 } as React.CSSProperties}>
    <GraphEditor testId="ge" tracks={[tr0]} duration={4} time={1} selTrack="a" selKey={0} onSelect={() => {}} onEdit={() => {}} /><button data-testid="ge-neighbour" style={{ height: 24 }}>Neighbour</button></div>);
} else if (location.hash === "#body-demo") {
  // Demo for the BODY criterion: the Body input panel in a fixed box; window.__bodyNodes() reads what the nodes would output.
  const th = "dark"; const tstyle = Object.entries({ ...tokens, ...colourAliases, ...themes[th] }).reduce((a, [k, v]) => ({ ...a, [k]: v }), {} as Record<string, string>);
  const def = bodyPanel(); document.getElementById("root")!.innerHTML = '<div class="nb-app" id="wrap" style="position:relative;width:420px;height:420px;background:var(--nb-bg);color:var(--nb-fg);font-family:system-ui,sans-serif"><div id="box" data-testid="demo-box" style="position:absolute;inset:0"></div></div>';
  const wrap = document.getElementById("wrap")!; Object.entries(tstyle).forEach(([k, v]) => wrap.style.setProperty(k, v)); wrap.style.colorScheme = th;
  def.mount(document.getElementById("box"), { getGraph: () => ({}), getOutput: () => undefined, send: () => {}, on: () => () => {} } as never);
  (window as unknown as Record<string, unknown>).__bodyNodes = () => Object.fromEntries(bodyNodeTypes.map((n) => { const o: Record<string, Float32Array> = {}; n.evaluate({ outputs: o, inputs: {}, params: { joint: 26, body: 0 } } as never); return [n.type, Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Array.from(v)]))]; }));
  (window as unknown as Record<string, unknown>).__body = () => bodyState();
} else if (location.hash === "#color-demo") {
  // Demo for the COLOR criterion: a colour picker with a plugin row (a warm/cool shift) and the colour shown as text.
  const th = "dark"; const tstyle = Object.entries({ ...tokens, ...colourAliases, ...themes[th] }).reduce((a, [k, v]) => ({ ...a, [k]: v }), {} as Record<string, string>);
  const Demo = () => { const [c, setC] = useState("#424852"); return <div className="nb-app" style={{ ...tstyle, colorScheme: th, background: "var(--nb-bg)", color: "var(--nb-fg)", fontFamily: "system-ui, sans-serif", width: 420, padding: 8 } as React.CSSProperties}>
    <ColorPicker value={c} onChange={setC} paletteKey="demo" extensions={[{ id: "warm", ja: "暖色", en: "Warm", render: (_v, set) => <button data-testid="ext-warm" onClick={() => set("#ffb060")}>Warm</button> }]} />
    <div data-testid="below">below</div><pre data-testid="cv">{c}</pre></div>; };
  createRoot(document.getElementById("root")!).render(<Demo />);
} else if (location.hash.startsWith("#mode-looks")) {
  const th = location.hash.endsWith("light") ? "light" : "dark"; const tstyle = Object.entries({ ...tokens, ...colourAliases, ...themes[th] }).reduce((a, [k, v]) => ({ ...a, [k]: v }), {} as Record<string, string>);
  // Look study for the Header mode switch: the same row with three looks (A segment, B pill, C caption + tabs between thin rules).
  registerWorkspaces("looks", ["Layout", "Pattern", "Show", "Sim", "Live"].map((n) => ({ id: n.toLowerCase(), ja: n, en: n, areas: { main: ["canvas"] } })));
  const Row = ({ name, children }: { name: string; children: React.ReactNode }) => <div data-testid={`look-${name}`} style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 8px", background: "var(--nb-panel)", borderBottom: "1px solid var(--nb-line)" }}><SB variant="danger" onClick={() => {}}>Stop all</SB>{children}<button style={{ height: 24 }}>↶</button><button style={{ height: 24 }}>↷</button><button style={{ height: 24 }}>Pause</button><button style={{ height: 24 }}>Step</button></div>;
  createRoot(document.getElementById("root")!).render(<div className="nb-app" style={{ ...tstyle, colorScheme: th, background: "var(--nb-bg)", color: "var(--nb-fg)", fontFamily: "system-ui, sans-serif", width: 620 } as React.CSSProperties}><Row name="A"><WorkspaceBar look="segment" /></Row><Row name="B"><WorkspaceBar look="pill" /></Row><Row name="C"><WorkspaceBar look="tabs" caption /></Row></div>);
} else if (location.hash.startsWith("#output-demo")) {
  // Demo for the OUTPANEL criterion: one output target in a small box. Frames run every 33 ms; the "app" sends 1 and the all-zero sends 0, so a test can read what was sent last.
  const th = "dark"; const tstyle = Object.entries({ ...tokens, ...colourAliases, ...themes[th] }).reduce((a, [k, v]) => ({ ...a, [k]: v }), {} as Record<string, string>);
  const w = window as unknown as { __last: string; __out: unknown; __stopped: number }; w.__last = ""; w.__stopped = 0;
  const ctl = createOutputController({ id: "demo", ja: "デモ出力", en: "Demo output", fields: [{ id: "host", ja: "宛先", en: "Host", kind: "text" }, { id: "port", ja: "ポート", en: "Port", kind: "number", min: 1, max: 65535 }, { id: "iface", ja: "インターフェース", en: "Interface", kind: "choice", options: () => [{ value: "a", label: "en0" }] }], defaults: { host: "10.0.0.2", port: 5568, iface: "a" }, zero: () => { w.__last = "zero"; } });
  w.__out = ctl; setInterval(() => ctl.frame(() => { w.__last = "values"; return true; }), 33);
  registerStopHook(() => { w.__stopped++; ctl.target.zero(); });
  const [bw, bh] = (location.hash.split(":")[1] ?? "300x230").split("x").map(Number);
  document.getElementById("root")!.innerHTML = '<div id="host" class="nb-app" data-testid="demo-box" style="position:relative;margin:8px;overflow:hidden;border:1px solid #888"></div>';
  const host = document.getElementById("host")!; host.style.width = bw + "px"; host.style.height = bh + "px"; Object.entries({ ...tstyle, "color-scheme": th, background: "var(--nb-bg)", color: "var(--nb-fg)" }).forEach(([k, v]) => host.style.setProperty(k, v as string));
  (window as unknown as { __stopAll: () => void }).__stopAll = () => { runStopHooks(); };
  createRoot(host).render(<OutputView targets={[ctl.target]} />);
} else if (location.hash === "#timeline-player-demo") {
  // Demo for the TLPLAYER criterion: timelinePanel({ player }) with a timeline-core Player, a player clock and the timeline.value node.
  document.documentElement.dataset.theme ??= "dark"; document.body.style.margin = "0";
  const th = "dark"; const tstyle = Object.entries({ ...tokens, ...colourAliases, ...themes[th] }).reduce((a, [k, v]) => ({ ...a, [k]: v }), {} as Record<string, string>);
  const qs = new URLSearchParams(location.search); const crowd = qs.get("crowd") ? [{ id: "c3", t: 4.15, name: "verse b", type: "marker" as const, repeat: { mode: "once" as const } }, { id: "c4", t: 4.3, name: "verse c", type: "marker" as const, repeat: { mode: "once" as const } }, { id: "c5", t: 8.2, name: "end b", type: "stop" as const, repeat: { mode: "once" as const } }] : [];
  const comp: Composition = { id: "show", name: "show", duration: 10, fps: 30, cues: [{ id: "c1", t: 4, name: "verse", type: "marker", repeat: { mode: "once" } }, { id: "c2", t: 8, name: "end", type: "marker", repeat: { mode: "once" } }, ...crowd], tracks: [{ id: "scene", kind: "value", name: "scene", enabled: true, target: "scene", keys: [{ t: 0, v: 0 }, { t: 10, v: 10 }] }] };
  const player = new Player({ schemaVersion: 1, compositions: [comp], queue: { enabled: false, loop: false } });
  const valueNode = timelineValuePlugin(() => player); const nodes: Record<string, any> = {}; valueNode.register({ registerNodeType: (d: any) => { nodes[d.type] = d; }, registerPortType() {}, registerIO() {}, registerPanel() {}, registerFamily() {}, setTypeRule() {} } as never);
  (window as unknown as { __tlp: unknown }).__tlp = { player, nodeValue: () => { const c: any = { inputs: {}, outputs: {}, state: {}, params: { track: "scene" }, time: 0, dt: 0, rng: Math.random }; nodes["timeline.value"].evaluate(c); return (c.outputs.out as Float32Array)[0]; }, clock: createPlayerClock(player) };
  const def = timelinePanel({ player }); const box = document.createElement("div"); box.style.cssText = `width:${Number(qs.get("w")) || 900}px;height:320px;position:relative`; const host = document.createElement("div"); host.className = "nb-app"; Object.assign(host.style, tstyle, { colorScheme: th, background: "var(--nb-bg)", color: "var(--nb-fg)" }); host.appendChild(box); document.getElementById("root")!.appendChild(host);
  def.mount(box as never, { on: () => () => {} } as never);
} else if (location.hash === "#timeline-edit-demo") {
  // Demo for the TLEDIT criterion: scenes in a sequence and markers, edited from the panel's edit strip.
  document.documentElement.dataset.theme ??= "dark"; document.body.style.margin = "0";
  const th = "dark"; const tstyle = Object.entries({ ...tokens, ...colourAliases, ...themes[th] }).reduce((a, [k, v]) => ({ ...a, [k]: v }), {} as Record<string, string>);
  const comp: Composition = { id: "show", name: "show", duration: 0, fps: 30, cues: [], tracks: [{ id: "lv", kind: "value", name: "Level", enabled: true, target: "level", keys: [{ t: 0, v: 0 }, { t: 10, v: 10 }] }, { id: "pn", kind: "value", name: "Pan", enabled: true, target: "pan", keys: [{ t: 0, v: 5 }] }], sequence: [{ id: "a", ref: "intro", duration: 4, label: "Intro" }, { id: "b", ref: "verse", duration: 6 }, { id: "c", ref: "end", duration: 3, hold: true }] };
  if (location.search.includes("groups")) comp.tracks.push({ id: "f1", kind: "value", name: "Row A", group: "Rows", enabled: true, target: "a", keys: [{ t: 1, v: 0 }, { t: 5, v: 10 }] }, { id: "f2", kind: "value", name: "Row B", group: "Rows", enabled: true, target: "b", keys: [{ t: 2, v: 0 }, { t: 6, v: 10 }] }); // criterion TRACKGROUP: two tracks in one group
  if (location.search.includes("steps")) registerValueSteps("pan", [{ value: 0, ja: "左", en: "Left" }, { value: 5, ja: "中央", en: "Centre" }, { value: 10, ja: "右", en: "Right" }]);
  const player = new Player({ schemaVersion: 1, compositions: [comp], queue: { enabled: false, loop: false } });
  (window as unknown as { __tle: unknown }).__tle = { player, edits: [] as unknown[] };
  // Event lanes (criterion CUELANES): two app lanes on the same time axis; items live in plain objects, edits arrive through onChange.
  const lanesData = [{ id: "snd", name: "Sound", items: [{ id: "s1", t: 1, duration: 2, label: "Intro" }, { id: "s2", t: 5, label: "Hit" }] as { id: string; t: number; duration?: number; label?: string }[], sel: null as string | null }, { id: "lgt", name: "Light", items: [{ id: "l1", t: 2, duration: 1.5, label: "Warm" }] as { id: string; t: number; duration?: number; label?: string }[], sel: null as string | null }];
  (window as unknown as { __lanes: unknown }).__lanes = lanesData; const lanesLog: unknown[] = []; (window as unknown as { __lanesLog: unknown }).__lanesLog = lanesLog;
  const def = timelinePanel({ player, graph: !location.search.includes("graphpanel"), eventLanes: location.search.includes("lanes") ? () => lanesData.map((d) => ({ id: d.id, name: d.name, items: d.items, selectedId: d.sel, onSelect: (id: string | null) => { d.sel = id; }, onChange: (id: string, patch: { t?: number; duration?: number }) => { lanesLog.push({ lane: d.id, id, patch }); const it = d.items.find((x) => x.id === id); if (it) Object.assign(it, patch); }, onAdd: (t: number) => { lanesLog.push({ lane: d.id, add: t }); d.items.push({ id: d.id + (d.items.length + 1), t, label: "New" }); } })) : undefined, timeFormatToggle: !location.search.includes("noframes"), contextItems: location.search.includes("ctx") ? (tg) => [{ id: "appItem", label: `App item (${tg.kind})`, run: () => { (window as unknown as { __ctxRan: string }).__ctxRan = tg.kind; } }] : undefined, scenes: () => [{ id: "intro", name: "Intro" }, { id: "verse", name: "Verse" }, { id: "end", name: "End" }], onEdit: (_c, e) => { ((window as unknown as { __tle: { edits: unknown[] } }).__tle).edits.push(e); } });
  const box = document.createElement("div"); box.style.cssText = "width:1000px;height:420px;position:relative"; const host = document.createElement("div"); host.className = "nb-app"; for (const [k, v] of Object.entries(tstyle)) host.style.setProperty(k, v); Object.assign(host.style, { colorScheme: th, background: "var(--nb-bg)", color: "var(--nb-fg)" }); host.appendChild(box); document.getElementById("root")!.appendChild(host);
  def.mount(box as never, { on: () => () => {} } as never);
  if (location.search.includes("graphpanel")) { const gbox = document.createElement("div"); gbox.style.cssText = "width:1000px;height:300px;position:relative"; host.appendChild(gbox); graphPanel({ player }).mount(gbox as never, { on: () => () => {} } as never); } // criterion GRAPHPANEL: the graph as its own panel
} else if (location.hash.startsWith("#timeline-demo")) {
  // Demo for the TLP criteria: the Timeline panel (scenes, overlays, cues, value and flag tracks) with a clock the test can set.
  const th = location.hash.endsWith("light") ? "light" : "dark"; const tstyle = Object.entries({ ...tokens, ...colourAliases, ...themes[th] }).reduce((a, [k, v]) => ({ ...a, [k]: v }), {} as Record<string, string>);
  const comp: Composition = { id: "m", name: "main", duration: 0, fps: 30,
    tracks: [{ id: "lvl", kind: "value", name: "level", enabled: true, target: "x/level", keys: [{ t: 0, v: 0 }, { t: 3, v: 0.8 }, { t: 6, v: 0.3 }, { t: 9, v: 1 }, { t: 12, v: 0.1 }] },
      { id: "hue", kind: "value", name: "hue", enabled: true, target: "x/hue", keys: [{ t: 0, v: 0.2, interp: "step" }, { t: 4, v: 0.9, interp: "step" }, { t: 8, v: 0.4, interp: "step" }] },
      { id: "hit", kind: "flag", name: "hits", enabled: true, target: "x/hit", flags: [{ t: 1.5, name: "hit" }, { t: 3, name: "hit" }, { t: 7.25, name: "kick" }, { t: 10, name: "hit" }] }, { id: "off", kind: "value", name: "mute me", enabled: false, target: "x/off", keys: [{ t: 0, v: 0.5 }, { t: 12, v: 0.5 }] }],
    cues: [{ id: "u", t: 2, name: "mine", type: "marker", repeat: { mode: "loop", count: 3 } }, { id: "v", t: 9.5, name: "outro", type: "marker", repeat: { mode: "once" } }],
    sequence: [{ id: "a", ref: "s.a", duration: 4, label: "Intro" }, { id: "b", ref: "s.b", duration: 6, hold: true }, { id: "c", ref: "s.c", duration: 2 }],
    clips: [{ id: "col", ref: "color.warm", lane: 1, start: 0, duration: 3, anchor: { segment: "b", offset: 1 } }, { id: "fx", ref: "fx.glow", lane: 1, start: 8, duration: 3 }, { id: "ov", ref: "text.title", lane: 2, start: 1, duration: 5 }] };
  const Demo = () => { const [t, setT] = useState(3); const [playing, setPlaying] = useState(false); const [sel, setSel] = useState<string | null>(null);
    (window as unknown as { __tl: unknown }).__tl = { setT, setPlaying, setSel };
    return <div className="nb-app" style={{ ...tstyle, colorScheme: th, background: "var(--nb-bg)", color: "var(--nb-fg)", fontFamily: "system-ui, sans-serif", width: 900, height: 340, margin: 8, position: "relative" } as React.CSSProperties}><TimelinePanel composition={comp} time={t} playing={playing} selectedClip={sel} onSeek={setT} onJumpToCue={(id) => setT(comp.cues.find((c) => c.id === id)!.t)} onTogglePlay={() => setPlaying((p) => !p)} onSelectClip={setSel} /></div>; };
  createRoot(document.getElementById("root")!).render(<Demo />);
} else if (location.hash === "#cuelist-demo") {
  // Demo for the CUELIST criterion: a cue list over three Looks; the values it outputs are shown so a test can read them.
  const looks: Record<string, Record<string, number>> = { dark: { "f1.dim": 0, "f1.r": 0 }, warm: { "f1.dim": 0.8, "f1.r": 1 }, blue: { "f1.dim": 1, "f1.r": 0 } };
  const player = new CueListPlayer([{ id: "q1", name: "Preset", ref: "dark", fade: 0 }, { id: "q2", name: "Warm up", ref: "warm", fade: 2 }, { id: "q3", name: "Blue", ref: "blue", fade: 1, follow: 0.5 }, { id: "q4", name: "End", ref: "dark", fade: 3 }], (r) => looks[r] ?? {});
  (window as unknown as { __cue: unknown }).__cue = player; setInterval(() => { player.advance(0.1); document.getElementById("vals")!.textContent = JSON.stringify(player.values()); }, 100);
  const lookNames: Record<string, string> = {}; (window as unknown as { __looks: unknown }).__looks = looks;
  const def = cueListPanel({ player, looks: () => Object.keys(looks).map((k) => ({ id: k, name: lookNames[k] ?? k })), onChange: () => { (window as unknown as { __saved: number }).__saved = ((window as unknown as { __saved?: number }).__saved ?? 0) + 1; },
    updateCue: (cue) => { looks[cue.ref] = { "f1.dim": 0.33, "f1.r": 0.5 }; }, renameLook: (id, name) => { lookNames[id] = name; }, calls: () => [{ id: "tl1", name: "Intro" }, { id: "tl2", name: "Outro" }] });
  document.getElementById("root")!.innerHTML = '<div class="nb-app" style="position:relative;width:640px;height:380px;margin:8px"><div id="box" data-testid="demo-box" style="position:absolute;inset:0"></div></div><div class="nb-app" id="status" style="width:640px;margin:8px"></div><pre id="vals" data-testid="vals"></pre>';
  createRoot(document.getElementById("status")!).render(<CueStatus player={player} />);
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
} else if (location.hash === "#assistant-install-demo") {
  // Demo for the ASSISTINST criterion: installAssistant with a fake desktop bridge (no network): standard graph tools, the app's own tool and state summary, scrubbed results.
  document.body.style.margin = "0";
  const doc: Graph = { schemaVersion: 1, plugins: [], nodes: [{ id: "a", type: "demo.t", pos: [0, 0], params: { gain: 1, apiKey: "sk-hidden-value" } }, { id: "b", type: "demo.t", pos: [0, 0], params: {} }], edges: [], groups: [], assets: [] }; const hist = createHistory(doc);
  const reqs: { tools: string[]; system: string; results: string[] }[] = []; (window as unknown as { __reqs: unknown }).__reqs = reqs; let key: string | null = null; let n = 0;
  const reg2 = new Registry(); reg2.nodeTypes.set("demo.t", { type: "demo.t", inputs: () => [], outputs: () => [], defaultParams: () => ({}), run: () => ({}) } as never);
  (window as unknown as { nodebaseAssistant: unknown }).nodebaseAssistant = { hasKey: async () => key !== null, setKey: async (k: string) => { key = k; }, clearKey: async () => { key = null; },
    send: async (req: { system: string; messages: { role: string; content: unknown }[]; tools: { name: string }[] }) => { const last = req.messages.at(-1)!; const results = (Array.isArray(last.content) ? last.content : []).filter((b: { type: string }) => b.type === "tool_result").map((b: { content: string }) => b.content); reqs.push({ tools: req.tools.map((t) => t.name), system: req.system, results });
      if (typeof last.content !== "string") return { content: [{ type: "text", text: "done" }], stop_reason: "end_turn", usage: { input_tokens: 10, output_tokens: 10 } };
      const use = (name: string, input: Record<string, unknown>) => [{ type: "tool_use", id: `t${++n}`, name, input }]; const t = last.content;
      return { content: /list/.test(t) ? use("graph_list", {}) : /set/.test(t) ? use("graph_setParam", { id: "a", key: "gain", value: 9 }) : /secret/.test(t) ? use("graph_setParam", { id: "a", key: "apiKey", value: "x" }) : /state/.test(t) ? use("app_describe", {}) : /ping/.test(t) ? use("demo_ping", {}) : [{ type: "text", text: "ok" }], stop_reason: "tool_use", usage: { input_tokens: 10, output_tokens: 10 } }; } };
  const { panel } = installAssistant({ graph: () => doc, history: () => hist, registry: reg2, getDryRun: () => true, help: { en: "This is the demo app: gain is the level." }, describe: () => ({ mode: "demo", wifiPassword: "pw1234", selected: "a" }),
    tools: [{ id: "demo.ping", ja: "ping", en: "Ping", description: "Ping the demo", schema: { type: "object", properties: {}, required: [] }, risk: "read", run: () => ({ ok: true, result: "pong" }) }] });
  const host = document.getElementById("root")!; host.innerHTML = '<div class="nb-app" style="position:relative;width:420px;height:520px;margin:8px"><div id="box" data-testid="demo-box" style="position:absolute;inset:0"></div></div><div id="gain" data-testid="demo-gain"></div>';
  panel.mount(document.getElementById("box"), { getGraph: () => doc, getOutput: () => undefined, send: () => {}, on: () => () => {} } as never); setInterval(() => { document.getElementById("gain")!.textContent = `gain=${doc.nodes[0].params.gain}`; }, 50);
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
if (location.search.includes("hintshelf")) { // test hook (criteria HINTBAR, SHELF): the hint bar on, and a box with a picture shelf and an empty note
  const el = document.createElement("div"); el.style.cssText = "position:fixed;left:0;top:40%;width:30rem;z-index:5;background:var(--nb-panel)"; const put = () => { const app = document.querySelector(".nb-app"); if (app) app.appendChild(el); else setTimeout(put, 50); }; put(); // inside the app root, where the look tokens are defined
  let sel: string | null = null; let items = [{ id: "a", name: "あ / A", picture: "✋" }, { id: "b", name: "とても長い名前のカード / A card with a very long name", picture: "✊", mark: "!" }];
  const shelf = domShelf({ items, selected: sel, testId: "tshelf", onPick: (id) => { sel = id; shelf.update({ selected: sel }); } }); const note = domEmptyNote({ text: "ここに置く / Put one here" }); el.append(shelf.el, note.el);
  (window as unknown as { __shelfAdd: () => void }).__shelfAdd = () => { items = [...items, { id: `n${items.length}`, name: `N${items.length}`, picture: "🤚" }]; shelf.update({ items }); };
}
if (location.search.includes("paramrow")) { // test hook (criterion PARAMROW): two parameter rows in a fixed box, with switches for the marks, the tag and the "changed by hand" dot
  const el = document.createElement("div"); el.style.cssText = "position:fixed;left:0;top:40%;width:26rem;z-index:5;background:var(--nb-panel)"; el.dataset.testid = "trows"; const put = () => { const app = document.querySelector(".nb-app"); if (app) app.appendChild(el); else setTimeout(put, 50); }; put();
  const a = domParamRow({ label: "とても長い名前のつまみをここに置いた / A slider with a very long name put here", value: 10, min: -20, max: 90, unit: "°", testId: "trow-a", onInput: (v) => a.update({ value: v, edited: true }), onReset: () => a.update({ value: 10, edited: false }) });
  const b = domParamRow({ label: "B", value: 0.5, min: 0, max: 1, step: 0.01, digits: 2, testId: "trow-b", onInput: (v) => b.update({ value: v }) }); el.append(a.el, b.el);
  (window as unknown as { __rowDress: (on: boolean) => void }).__rowDress = (on) => a.update(on ? { ranges: [{ from: 0, to: 80, tone: "ok" }, { from: -10, to: 90, tone: "warn" }], tag: { text: "S", tone: "warn", title: "tag" }, edited: true } : { ranges: [], tag: null, edited: false });
}
if (location.search.includes("viewbg")) { // test hook (criterion VIEWBG): a 3D view drawn the usual way (attachViewport3D on a canvas) inside a panel body
  const box = document.createElement("div"); box.style.cssText = "position:fixed;left:0;top:30%;width:24rem;height:10rem;z-index:5;background:var(--nb-panel)"; box.dataset.testid = "vb-panel";
  const cv = document.createElement("canvas"); cv.style.cssText = "display:block;width:70%;height:70%;margin:1rem"; cv.dataset.testid = "vb-view"; box.append(cv);
  const put = () => { const app = document.querySelector(".nb-app"); if (app) { app.append(box); attachViewport3D(cv as never, { home: { target: [0, 0, 0], distance: 10, yawDeg: 0, pitchDeg: 0, ortho: false }, onChange: () => {} }); } else setTimeout(put, 50); }; put();
}
if (location.search.includes("numrow")) { // test hook (criterion NUMROW): two number rows in a fixed box, with a switch for the tag and the unit
  const el = document.createElement("div"); el.style.cssText = "position:fixed;left:0;top:40%;width:26rem;z-index:5;background:var(--nb-panel)"; el.dataset.testid = "nrows"; const put = () => { const app = document.querySelector(".nb-app"); if (app) app.append(el); else setTimeout(put, 50); }; put();
  const a = domNumberRow({ label: "とても長い名前の数値をここに置いた / A number with a very long name put here", value: 12.5, unit: "mm", digits: 1, defaultValue: 10, step: 0.5, testId: "nrow-a", onCommit: (v) => a.update({ value: v }) });
  const b = domNumberRow({ label: "B", value: 3, min: 0, max: 8, testId: "nrow-b", onCommit: (v) => b.update({ value: v }), onReset: () => b.update({ value: 3 }), isDefault: false }); el.append(a.el, b.el);
  (window as unknown as { __numDress: (on: boolean) => void }).__numDress = (on) => a.update(on ? { tag: { text: "?", tone: "warn", title: "no source" }, unit: "°" } : { tag: null, unit: "mm" });
}
if (location.search.includes("apitest")) registry.panels.set("apitest", { id: "apitest", title: "apitest", slot: "side", mount(el: HTMLElement, api: unknown) { (window as unknown as { __api: unknown }).__api = api; el.textContent = "apitest"; return () => {}; } } as never); // test hook: lets a criterion send setParam through the host like a panel slider
const graph: Graph = demoGraph();
if (location.search.includes("multi")) { // test hook (criterion MULTIEDIT): two node types whose params differ in name but share keys, to try multi-select editing
  const mk = (t: string, a: string, b: string) => registry.registerNodeType({ type: t, params: [{ name: `${a}_mcp`, default: 10, shared: "mcp" }, { name: `${b}_pip`, default: 5 }, { name: "curl", default: 0 }, { name: "on", default: true }], inputs: () => [], outputs: () => [], evaluate() {} } as never);
  mk("multi.a", "ring", "ring"); mk("multi.b", "little", "little");
  graph.nodes.push({ id: "m1", type: "multi.a", pos: [40, 40], params: { ring_mcp: 11 } } as never, { id: "m2", type: "multi.b", pos: [340, 40], params: { little_mcp: 33, curl: 2 } } as never);
}
(appOpt("extend") as ((g: Graph) => void) | undefined)?.(graph);
const runJobInWorker = createWorkerRunner(() => app.spawnWorker() as never);
const jobs = Object.fromEntries(app.jobIds.map((id) => [id, runJobInWorker(id)]));
const host = await app.makeHost(graph);
createRoot(document.getElementById("root")!).render(<App graph={graph} registry={registry} jobs={jobs as never} layout={host.layout} toolbarExtra={host.toolbarExtra} historyFor={host.historyFor} undoRedo={host.undoRedo} undoState={(host as { undoState?: () => { canUndo: boolean; canRedo: boolean } }).undoState} unsavedState={(host as { unsavedState?: () => unknown }).unsavedState} readOnly={(host as { readOnly?: () => boolean }).readOnly} readOnlyAllow={(host as { readOnlyAllow?: never }).readOnlyAllow} headerOptions={(host as { headerOptions?: () => never }).headerOptions} hintBar={(host as { hintBar?: boolean | { ja: string; en: string } }).hintBar ?? (location.search.includes("hintshelf") ? true : undefined)} assistant={location.search.includes("noassistant") ? undefined : (host as { assistant?: never }).assistant ?? (location.search.includes("assistant") ? ((ctx: { graph(): Graph }) => ({ help: { en: "Shell test app." }, describe: () => ({ nodes: ctx.graph().nodes.length }), tools: [{ id: "shell.ping", ja: "ping", en: "Ping", description: "Ping", schema: { type: "object", properties: {}, required: [] }, risk: "read", run: () => ({ ok: true, result: "pong" }) }] })) as never : undefined)} documents={{ ...(host as { documents?: DocumentOptions }).documents, blockOpen: () => (host as { documents?: DocumentOptions }).documents?.blockOpen?.() ?? (window as unknown as { __blockOpen?: string }).__blockOpen }} />);
// The app's config may export `demo` (an AppDemoConfig): scenarios, tools, sample snapshot. The shell then carries the auto demo: #demo or #demo=<id> opens it, window.__demoCheck serves CI.
// An app that needs the running graph / registry / host to build its demo (callTool, snapshot, restore) exports `makeDemo(ctx)` instead: ctx = { registry, graph, host } (the live objects; `host` is what the app's own makeHost returned).
const appDemo = { demo: appOpt("demo") as AppDemoConfig | undefined, makeDemo: appOpt("makeDemo") as ((ctx: { registry: Registry; graph: Graph; host: unknown }) => AppDemoConfig) | undefined }; const demoCfg = appDemo.makeDemo ? appDemo.makeDemo({ registry, graph, host }) : appDemo.demo;
if (demoCfg) setTimeout(() => installAppDemo(demoCfg), 300);
}
