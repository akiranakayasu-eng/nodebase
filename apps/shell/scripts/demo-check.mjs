// demo-check.mjs — plays every auto-demo scenario at depth 1, 2 and 3 (English and Japanese) in headless Chromium and fails when it breaks.
// 自動デモの再生検査: 各シナリオを深さ 1〜3・英日で最後まで再生し、壊れていたら CI を赤にする。
// What it checks per run: the runner ends ("ended", not "failed"); every target of a shown step exists; no other element of the page moves or resizes while the demo plays
// (elements in `allowMove` and the demo overlay excepted); zero calls reached a device (`deviceCalls()` stays 0). It also lists the tools / testids of the app's catalog that no scenario uses (a warning, not a failure).
// Page contract — a route of the app (default "#demo-run") sets window.__demoCheck = { scenarios: [{ id, scenario, make(depth, lang), reset() }], deviceCalls(), catalog?: { tools, testids }, allowMove?: string[] }.
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
const root = path.resolve("dist/renderer");
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm" };
const srv = createServer(async (q, r) => { try { const f = path.join(root, q.url === "/" ? "index.html" : q.url.split("?")[0]); r.setHeader("content-type", types[path.extname(f)] ?? "application/octet-stream"); r.end(await readFile(f)); } catch { r.statusCode = 404; r.end(); } }).listen(0);
await new Promise((r) => srv.on("listening", r));
const url = `http://localhost:${srv.address().port}/`;
const routes = (process.env.DEMO_ROUTES || "#demo-run").split(",");
const b = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
let failed = 0;
for (const route of routes) {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); p.setDefaultTimeout(20000);
  await p.addInitScript(() => localStorage.setItem("nodebase-lang", "en"));
  await p.goto(url + route); await p.waitForFunction(() => window.__demoCheck, null, { timeout: 15000 }).catch(() => {});
  if (!(await p.evaluate(() => !!window.__demoCheck))) { console.log(`✗ ${route}: the page has no window.__demoCheck`); failed++; await p.close(); continue; }
  const list = await p.evaluate(() => window.__demoCheck.scenarios.map((s) => s.id));
  const used = { tools: new Set(), testids: new Set() };
  for (const id of list) for (const depth of [1, 2, 3]) for (const lang of ["en", "ja"]) {
    const res = await p.evaluate(async ({ id, depth, lang }) => {
      const dc = window.__demoCheck, sc = dc.scenarios.find((s) => s.id === id); await sc.reset();
      const allow = new Set(dc.allowMove ?? []);
      const rects = () => { const m = {}; for (const e of document.querySelectorAll("[data-testid]")) { const t = e.getAttribute("data-testid"); if (allow.has(t) || e.closest("[data-demo-layer]")) continue; const r = e.getBoundingClientRect(); m[t] = [r.x, r.y, r.width, r.height]; } return m; };
      const first = rects(); const moved = new Set(); const missing = new Set();
      const iv = setInterval(() => { const now = rects(); for (const [t, a] of Object.entries(first)) { const c = now[t]; if (!c) { missing.add(t); continue; } if (a.some((v, i) => Math.abs(v - c[i]) > 0.75)) moved.add(t); } }, 40);
      const dev0 = dc.deviceCalls(); const runner = sc.make(depth, lang); runner.setSpeed?.(8); const st = await runner.runAll(); clearInterval(iv);
      return { status: st.status, error: st.error, total: st.total, moved: [...moved], dev: dc.deviceCalls() - dev0 };
    }, { id, depth, lang }).catch((e) => ({ status: "crashed", error: String(e).slice(0, 200), moved: [], dev: 0 }));
    const problems = [];
    if (res.status !== "ended") problems.push(`status ${res.status}${res.error ? ": " + res.error : ""}`);
    if (res.moved.length) problems.push(`moved: ${res.moved.slice(0, 5).join(", ")}`);
    if (res.dev) problems.push(`${res.dev} device call(s)`);
    console.log(`${problems.length ? "✗" : "✓"} ${route} ${id} depth ${depth} ${lang}${problems.length ? " — " + problems.join("; ") : ` (${res.total} steps)`}`); if (problems.length) failed++;
  }
  const cover = await p.evaluate(() => { const dc = window.__demoCheck; const t = new Set(), e = new Set(); const walk = (s) => { for (const ch of s.scenario.chapters) for (const st of ch.steps) { if (st.do?.tool) t.add(st.do.tool); if (st.do?.testid) e.add(st.do.testid); if (st.target?.testid) e.add(st.target.testid); if (st.expect?.tool) t.add(st.expect.tool); } }; dc.scenarios.forEach(walk); return { tools: [...t], testids: [...e], cat: dc.catalog ?? null }; });
  if (cover.cat) { const mt = cover.cat.tools.filter((x) => !cover.tools.includes(x)), me = cover.cat.testids.filter((x) => !cover.testids.includes(x)); console.log(`△ ${route} not in any scenario: ${mt.length} tool(s)${mt.length ? " [" + mt.join(", ") + "]" : ""}, ${me.length} testid(s)${me.length ? " [" + me.join(", ") + "]" : ""}`); }
  await p.close();
}
await b.close(); srv.close();
console.log(failed ? `\n${failed} failed` : "\nall demo scenarios play at depth 1-3");
process.exit(failed ? 1 : 0);
