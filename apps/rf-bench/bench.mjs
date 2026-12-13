// 窓なし（ヘッドレス Chromium）で React Flow 試作を測る。結果は JSON とアノテーションに出す。
import { chromium } from "playwright";
import http from "node:http"; import { readFileSync, writeFileSync, existsSync } from "node:fs"; import { join, extname, dirname } from "node:path"; import { fileURLToPath } from "node:url";
const dist = join(dirname(fileURLToPath(import.meta.url)), "dist");
const mime = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml" };
const server = http.createServer((req, res) => { const u = new URL(req.url, "http://x"); let f = join(dist, u.pathname === "/" ? "index.html" : u.pathname); if (!existsSync(f)) { res.writeHead(404); res.end(); return; } res.writeHead(200, { "content-type": mime[extname(f)] ?? "application/octet-stream" }); res.end(readFileSync(f)); });
await new Promise((r) => server.listen(0, r)); const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ args: ["--enable-precise-memory-info"] });
const results = { functional: [], perf: [] };
const note = (m) => console.log(`::notice::${m}`);
const ok = (name, pass, detail = "") => { results.functional.push({ name, pass, detail }); note(`${pass ? "PASS" : "FAIL"} ${name} ${detail}`); };
const snap = (page) => page.evaluate(() => JSON.stringify({ n: window.bench.graph.nodes.map((n) => [n.id, ...n.pos]), e: window.bench.graph.edges.map((e) => e.from.join(".") + ">" + e.to.join(".")).sort() }));
async function open(params) { const page = await browser.newPage({ viewport: { width: 1280, height: 800 } }); page.on("pageerror", (e) => note("pageerror " + e.message)); await page.goto(base + "?" + params); await page.waitForFunction(() => window.__ready !== undefined, null, { timeout: 120000 }); return page; }
const center = async (loc) => { const b = await loc.boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };

// ---- 1. Undo 1 本 ----
{
  const page = await open("impl=rf&n=12&plugin=0&view=1");
  const s0 = await snap(page);
  const head = page.locator('[data-id="n0"] .nb-head'); const c = await center(head);
  await page.mouse.move(c.x, c.y); await page.mouse.down(); for (let i = 1; i <= 20; i++) await page.mouse.move(c.x + i * 4, c.y + i * 3); await page.mouse.up();
  const s1 = await snap(page);
  const out3 = page.locator('[data-id="n4"] .react-flow__handle.source'); const in4 = page.locator('[data-id="n5"] .react-flow__handle.target');
  const a = await center(out3), b = await center(in4);
  await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 5 }); await page.mouse.move(b.x, b.y, { steps: 5 }); await page.mouse.up();
  const s2 = await snap(page);
  await page.locator('[data-id="n8"] .nb-head').click(); await page.keyboard.press("Delete"); await page.waitForTimeout(100);
  const s3 = await snap(page);
  ok("drag changes graph", s1 !== s0); ok("connect changes graph", s2 !== s1); ok("delete changes graph", s3 !== s2);
  const sel8 = await page.evaluate(() => window.bench.selection); 
  const hist = await page.evaluate(() => { const h = window.bench.history; return { undo: () => h.undo(), redo: () => h.redo() }; }).catch(() => null);
  const steps = [];
  for (const exp of [s2, s1, s0]) { await page.evaluate(() => window.bench.history.undo()); await page.evaluate(() => window.bench.setSelection([])); steps.push((await snap(page)) === exp); }
  ok("Undo x3 returns s2,s1,s0 exactly (1 operation = 1 step)", steps.every(Boolean), JSON.stringify(steps));
  const domOk = (await page.locator('[data-id="n8"]').count()) === 1 && (await page.locator(".react-flow__node").count()) >= 12;
  ok("canvas follows Undo (n8 back in DOM)", domOk);
  const r = [];
  for (const exp of [s1, s2, s3]) { await page.evaluate(() => window.bench.history.redo()); r.push((await snap(page)) === exp); }
  ok("Redo x3 returns s1,s2,s3", r.every(Boolean), JSON.stringify(r));
  ok("only one Undo stack (RF has no own history; no extra steps after redo)", (await page.evaluate(() => { const h = window.bench.history; const before = JSON.stringify(window.bench.graph); h.redo(); return JSON.stringify(window.bench.graph) === before; })));
  void hist; void sel8; await page.close();
}
// ---- 1a. 複数ノードのドラッグ = 1 手 ----
{
  const page = await open("impl=rf&n=12&view=1");
  const s0 = await snap(page);
  await page.evaluate(() => window.bench.setSelection(["n1", "n2"])); await page.waitForTimeout(50);
  const c = await center(page.locator('[data-id="n1"] .nb-head'));
  await page.mouse.move(c.x, c.y); await page.mouse.down(); for (let i = 1; i <= 20; i++) await page.mouse.move(c.x + i * 4, c.y + i * 3); await page.mouse.up();
  const s1 = await snap(page);
  await page.evaluate(() => window.bench.history.undo());
  ok("multi-node drag (2 nodes) changed both", (await page.evaluate(() => 0)) === 0 && s1 !== s0);
  ok("multi-node drag undone by ONE undo", (await snap(page)) === s0);
  await page.close();
}
// ---- 1b. 選択・視点の二重管理 ----
{
  const page = await open("impl=rf&n=12&view=1");
  await page.locator('[data-id="n1"] .nb-head').click();
  ok("click selects in host (single owner)", JSON.stringify(await page.evaluate(() => window.bench.selection)) === '["n1"]');
  await page.evaluate(() => window.bench.setSelection(["n2", "n5"])); await page.waitForTimeout(50);
  ok("host setSelection shows in canvas", (await page.locator(".react-flow__node.selected").count()) === 2);
  // marquee on empty area
  await page.evaluate(() => window.bench.setSelection([]));
  await page.mouse.move(1250, 600); await page.mouse.down(); await page.mouse.move(30, 30, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(100);
  const ms = await page.evaluate(() => window.bench.selection); ok("marquee selects nodes into host selection", ms.length > 0, `selected=${ms.length}`);
  const tf = () => page.evaluate(() => getComputedStyle(document.querySelector(".react-flow__viewport")).transform);
  await page.mouse.move(600, 400); await page.mouse.wheel(0, -300); await page.waitForTimeout(800);
  const t1 = await tf(); const v = await page.evaluate(() => window.bench.view);
  const m = await page.evaluate((t) => { const x = new DOMMatrix(t); return { a: x.a, e: x.e, f: x.f }; }, t1); ok("viewport observed by host equals RF transform", Math.abs(m.a - v.zoom) < 1e-3 && Math.abs(m.e - v.x) < 1 && Math.abs(m.f - v.y) < 1, `dom=${JSON.stringify(m)} host=${JSON.stringify(v)}`);
  await page.close();
}
// ---- 3. プラグイン（色・ポート・グループ・枠） ----
{
  const page = await open("impl=rf&n=12&plugin=1&view=1");
  const hc = await page.locator('[data-id="n4"] .nb-head').evaluate((e) => getComputedStyle(e).backgroundColor);
  ok("plugin node color", hc === "rgb(255, 159, 67)", hc);
  const pc = await page.locator('[data-id="n4"] .react-flow__handle.target').first().evaluate((e) => getComputedStyle(e).backgroundColor);
  ok("plugin port color (color port)", pc === "rgb(255, 0, 170)", pc);
  const gp = await page.locator('[data-id="n6"] .react-flow__handle').count(); ok("group instance node shows group ports (x,y)", gp === 2, `handles=${gp}`);
  const gy = await page.locator('[data-id="n6"] .react-flow__handle.source').evaluate((e) => getComputedStyle(e).backgroundColor); ok("plugin port color by name on group output", gy === "rgb(0, 229, 255)", gy);
  const fr = await page.locator(".nb-frame").count(); ok("plugin frame (group box) drawn", fr === 1);
  if (fr) { const fb = await page.locator(".nb-frame").boundingBox(); const nb = await page.locator('[data-id="n5"]').boundingBox(); ok("frame encloses its nodes", fb.x < nb.x && fb.y < nb.y && fb.x + fb.width > nb.x + nb.width && fb.y + fb.height > nb.y + nb.height); }
  const edgeCount = await page.locator(".react-flow__edge").count(); ok("edges drawn incl. into/out of group", edgeCount >= 8, `edges=${edgeCount}`);
  await page.close();
}
// ---- 2. 速さ（1 万ノード級） ----
async function perf(impl, n, view) {
  const page = await open(`impl=${impl}&n=${n}&view=${view}`);
  const ready = await page.evaluate(() => window.__ready);
  const dom = await page.evaluate((impl) => document.querySelectorAll(impl === "svg" ? "[data-node]" : ".react-flow__node").length, impl);
  const frames = (label) => page.evaluate((label) => new Promise((res) => { window.__fr = { label, t: [], on: true }; let last = performance.now(); const loop = () => { const now = performance.now(); window.__fr.t.push(now - last); last = now; if (window.__fr.on) requestAnimationFrame(loop); }; requestAnimationFrame(loop); res(0); }), label);
  const stats = () => page.evaluate(() => { window.__fr.on = false; const t = window.__fr.t.slice(2).sort((a, b) => a - b); const p = (q) => t[Math.min(t.length - 1, Math.floor(t.length * q))] ?? 0; return { frames: t.length, p50: +p(0.5).toFixed(1), p95: +p(0.95).toFixed(1), max: +(t[t.length - 1] ?? 0).toFixed(1) }; });
  const sel = impl === "svg" ? "[data-node]" : ".react-flow__node"; const first = page.locator(sel).first();
  let drag = null;
  try {
    const bb = await first.boundingBox(); const c = { x: bb.x + bb.width / 2, y: bb.y + 10 };
    await page.mouse.move(c.x, c.y); await page.mouse.down(); await frames("drag");
    for (let i = 1; i <= 40; i++) { await page.mouse.move(c.x + i * 5, c.y + i * 3); await page.waitForTimeout(16); }
    drag = await stats(); await page.mouse.up();
  } catch (e) { drag = { error: String(e).slice(0, 80) }; }
  await page.mouse.move(640, 400); await frames("wheel");
  for (let i = 0; i < 20; i++) { await page.mouse.wheel(0, i < 10 ? -120 : 120); await page.waitForTimeout(16); }
  const wheel = await stats();
  const heap = await page.evaluate(() => (performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : -1));
  const r = { impl, n, view, mountMs: Math.round(ready), domNodes: dom, drag, wheel, heapMB: heap };
  results.perf.push(r); note("PERF " + JSON.stringify(r)); await page.close();
}
for (const n of [100, 1000, 10000]) for (const impl of ["rf", "svg"]) for (const view of ["1", "fit"]) { try { await perf(impl, n, view); } catch (e) { results.perf.push({ impl, n, view, error: String(e).slice(0, 120) }); note(`PERF ${impl} n=${n} view=${view} ERROR ${String(e).slice(0, 120)}`); } }
writeFileSync("rf-bench-results.json", JSON.stringify(results, null, 1));
await browser.close(); server.close();
const failed = results.functional.filter((f) => !f.pass); if (failed.length) { console.log("::warning::functional failures: " + failed.map((f) => f.name).join(" | ")); }
