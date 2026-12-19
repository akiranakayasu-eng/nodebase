// The official way for an app to carry the auto demo: the app's config exports `demo` (an AppDemoConfig); the shell calls installAppDemo(demo) once after the app is up.
// It builds the runner and the overlay from the app's scenarios and tool registry, opens the demo from the URL (#demo or #demo=<scenario id>) or from start(), and puts
// window.__demoCheck in place for CI (apps/shell/scripts/demo-check.mjs and demo-record.mjs). The base knows nothing about any app: scenarios, samples and tools are the app's.
import { createRoot } from "react-dom/client";
import { useState } from "react";
import { createDemoRunner, validateScenario, type DemoHost, type DemoScenario } from "../../demo/src";
import { DemoOverlay, createDomDemoHost } from "./DemoOverlay";

export interface AppDemoConfig {
  /** The scenarios (nodebase.demo/1). Each is validated against `tools` and `testids` when installed; problems are written to the console. */
  scenarios: { id: string; scenario: DemoScenario }[];
  /** Run a tool of the app's registry. The demo always passes dryRun: true. */
  callTool: DemoHost["callTool"];
  /** A copy of the demo project (the app's sample, never the user's project) and a way back to it. */
  snapshot: DemoHost["snapshot"];
  restore: DemoHost["restore"];
  /** Tools that reach real equipment (the registry's `risk: "device"`). The demo refuses to call them and CI counts the attempts (must be 0). */
  deviceTools?: string[];
  /** For validation and the coverage list: every tool id and every data-testid the app has. */
  catalog?: { tools: string[]; testids: string[] };
  /** data-testid values that may legitimately move while a demo plays (a list that grows at its end). Everything else must stay put. */
  allowMove?: string[];
  /** Called when a demo opens / closes (e.g. to put the app into its sample project and back). */
  onOpen?(): void | Promise<void>;
  onClose?(): void | Promise<void>;
}
export interface InstalledDemo { start(id?: string, o?: { depth?: 1 | 2 | 3; lang?: "en" | "ja" }): void; stop(): void; ids: string[]; /** id and bilingual title of each scenario, for the Header's Demo menu */ list: { id: string; title: { en: string; ja: string } }[] }
type W = Window & { __demoCheck?: unknown; __nbDemo?: InstalledDemo };

export function installAppDemo(cfg: AppDemoConfig): InstalledDemo {
  let device = 0; const blocked = new Set(cfg.deviceTools ?? []);
  const callTool: DemoHost["callTool"] = async (id, args, o) => { if (blocked.has(id)) { device++; return { ok: false, reason: `demo: ${id} reaches real equipment and is never called in a demo` }; } return cfg.callTool(id, args, o); };
  for (const s of cfg.scenarios) { const issues = validateScenario(s.scenario, { tools: cfg.catalog ? Object.fromEntries(cfg.catalog.tools.map((t) => [t, { risk: blocked.has(t) ? "device" as const : "read" as const }])) : undefined, testids: cfg.catalog ? new Set(cfg.catalog.testids) : undefined }); if (issues.length) console.warn(`[demo] scenario "${s.id}" has ${issues.length} problem(s)`, issues.slice(0, 10)); }
  const host = createDomDemoHost({ callTool, snapshot: cfg.snapshot, restore: cfg.restore });
  const box = document.createElement("div"); box.setAttribute("data-demo-mount", ""); document.body.appendChild(box); const root = createRoot(box);
  let current: ReturnType<typeof createDemoRunner> | null = null;
  const View = () => { const [r, setR] = useState(current); show = (x) => setR(x); return r ? <DemoOverlay runner={r} onClose={() => { api.stop(); }} /> : null; };
  let show: (r: ReturnType<typeof createDemoRunner> | null) => void = () => {}; root.render(<View />);
  const make = (id: string, depth: 1 | 2 | 3, lang: "en" | "ja") => { const s = cfg.scenarios.find((x) => x.id === id) ?? cfg.scenarios[0]; return createDemoRunner(s.scenario, host, { depth, lang }); };
  const api: InstalledDemo = {
    ids: cfg.scenarios.map((s) => s.id), list: cfg.scenarios.map((s) => ({ id: s.id, title: s.scenario.title })),
    start(id, o) { void (async () => { await cfg.onOpen?.(); current = make(id ?? cfg.scenarios[0].id, o?.depth ?? 2, o?.lang ?? (localStorage.getItem("nodebase-lang") === "ja" ? "ja" : "en")); show(current); current.play(); })(); },
    stop() { current?.stop(); current = null; show(null); void cfg.onClose?.(); },
  };
  (window as W).__nbDemo = api; window.dispatchEvent(new Event("nb-demo-installed"));
  (window as W).__demoCheck = {
    scenarios: cfg.scenarios.map((s) => ({ id: s.id, scenario: s.scenario, make: (depth: 1 | 2 | 3, lang: "en" | "ja") => make(s.id, depth, lang), reset: async () => { await cfg.onOpen?.(); }, show: (r: ReturnType<typeof createDemoRunner>) => { current = r; show(r); } })),
    deviceCalls: () => device, catalog: cfg.catalog, allowMove: cfg.allowMove,
  };
  const fromHash = () => { const m = /^#demo(?:=([\w.-]+))?$/.exec(location.hash); if (m) api.start(m[1]); };
  window.addEventListener("hashchange", fromHash); fromHash();
  return api;
}
