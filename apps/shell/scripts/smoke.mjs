// Open the built renderer in Chromium, check that the editor shows nodes, and save screenshots.
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
const root = path.resolve("dist/renderer");
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
const srv = createServer(async (q, r) => { try { const f = path.join(root, q.url === "/" ? "index.html" : q.url.split("?")[0]); r.setHeader("content-type", types[path.extname(f)] ?? "application/octet-stream"); r.end(await readFile(f)); } catch { r.statusCode = 404; r.end(); } }).listen(0);
const port = srv.address().port;
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1280, height: 800 } }); await p.addInitScript(() => { if (localStorage.getItem("nodebase-lang") === null) localStorage.setItem("nodebase-lang", "both"); if (localStorage.getItem("nodebase-minimap") === null && !localStorage.getItem("nb-test-minimap-default")) localStorage.setItem("nodebase-minimap", "off"); }); if (!process.env.NB_GUIDE) await p.addInitScript(() => localStorage.setItem("nodebase-guide-done", "1"));
const errors = []; p.on("pageerror", (e) => errors.push(String(e))); p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
await p.goto(`http://localhost:${port}/`); await p.waitForSelector("[data-testid=node-canvas]");
const nodes = await p.locator("[data-node]").count();
await p.screenshot({ path: "smoke-1.png" });
// select a node and drag it; wheel zoom; press 全停止
const first = p.locator("[data-node]").first(); const box = await first.boundingBox();
await p.mouse.move(box.x + 30, box.y + 10); await p.mouse.down(); await p.mouse.move(box.x + 130, box.y + 110, { steps: 5 }); await p.mouse.up();
await p.mouse.move(500, 400); await p.mouse.wheel(0, -300); await p.locator(".uw-pa-fit").click(); await p.waitForTimeout(300);
await p.getByTestId("header-mode").click(); await p.getByTestId("header-mode-opt-device").click(); await p.getByRole("button", { name: "■ 全停止 / Stop all", exact: true }).click();
// 全停止 must really stop the engine (Akira 12/11): ticks stay frozen, then Run resumes
{ const tk = async () => Number((await p.getByTestId("debug-ticks").innerText()).match(/tick (\d+)/)[1]);
  await p.waitForTimeout(300); const a = await tk(); await p.waitForTimeout(600); const b = await tk();
  if (b !== a) { console.log("全停止 did not stop the engine", a, b); process.exit(1); }
  await p.getByRole("button", { name: "▶ 実行 / Run", exact: true }).click(); }
await p.screenshot({ path: "smoke-2.png" });
// add a node: double-click on empty canvas, search, Enter
const before = await p.locator("[data-node]").count();
const cb = await p.getByTestId("node-canvas").boundingBox(); const spot = await p.evaluate(({ x, y, w, h }) => { for (let yy = y + h - 130; yy > y + h / 3; yy -= 40) for (let xx = x + 15; xx < x + w - 15; xx += 40) { const e = document.elementFromPoint(xx, yy); if (e && e.closest(".react-flow") && !e.closest("[data-node],.react-flow__edge,.react-flow__handle,.react-flow__minimap,.react-flow__controls,.react-flow__panel,button")) return { x: xx, y: yy }; } return null; }, { x: cb.x, y: cb.y, w: cb.width, h: cb.height });
if (!spot) { console.log("no empty canvas spot"); process.exit(1); }
const search = p.getByPlaceholder("検索 / Search", { exact: true });
for (let k = 0; k < 3; k++) { await p.waitForTimeout(300); await p.mouse.dblclick(spot.x, spot.y); if (await search.isVisible({ timeout: 1500 }).catch(() => false)) break; }
await search.fill("std.add"); await p.getByRole("dialog").locator("button").first().waitFor({ timeout: 4000 }).catch(() => undefined); await p.waitForTimeout(250);
for (let k = 0; k < 3 && !(await p.getByTestId("placing-ghost").count()); k++) { await p.keyboard.press("Enter"); await p.getByTestId("placing-ghost").waitFor({ timeout: 1500 }).catch(() => undefined); } // pick in the menu (retry if the key came before the list was ready)
 await p.mouse.move(spot.x + 2, spot.y + 2); await p.waitForTimeout(150); await p.keyboard.press("Enter"); // pick in the menu, then place at the pointer
await p.waitForFunction((n) => document.querySelectorAll("[data-node]").length > n, before, { timeout: 4000 }).catch(() => undefined); // a slow machine may take longer than a fixed wait
const after = await p.locator("[data-node]").count();
if (after !== before + 1) {
  const d = await p.evaluate(() => ({ dialog: !!document.querySelector("[role=dialog]"), ghost: !!document.querySelector("[data-testid=placing-ghost]"), rows: [...document.querySelectorAll("[role=dialog] button")].slice(0, 3).map((b) => b.textContent), input: document.querySelector("[role=dialog] input")?.value ?? null, focus: document.activeElement?.tagName }));
  console.log("add-node failed", before, after, JSON.stringify(d), JSON.stringify(spot), "errors:", JSON.stringify(errors.slice(0, 3)));
  await p.keyboard.press("Enter"); await p.waitForTimeout(500); console.log("after a second Enter:", await p.locator("[data-node]").count(), "ghost:", await p.getByTestId("placing-ghost").count());
  process.exit(1); }
// save then open (browser fallback: download / file chooser)
const [dl] = await Promise.all([p.waitForEvent("download"), p.evaluate(() => window.nodebaseCommands.run("doc.save"))]);
const saved = await (await import("node:fs/promises")).readFile(await dl.path(), "utf8");
if (!saved.includes('"schemaVersion"') || !saved.includes("std.add")) { console.log("save failed"); process.exit(1); }
// 4-panel layout present; selecting a node draws a scope
for (const id of ["library", "node-canvas", "debug-panel", "scope"]) if (await p.getByTestId(id).count() !== 1) { console.log("missing panel", id); process.exit(1); }
await p.locator("[data-node=lfo]").click({ position: { x: 40, y: 10 } }); await p.waitForTimeout(500);
const scopeLabel = await p.getByTestId("scope-time").innerText(); if (!scopeLabel.includes("lfo.out")) { console.log("scope", scopeLabel); process.exit(1); }
await p.screenshot({ path: "smoke-3-layout.png" });
// timeline: a key on lfo's first numeric param shows up in the key list and can be deleted
{ const first = p.locator('[data-testid^="key-"]').first(); await first.click(); await first.click();
  const n1 = await p.getByTestId("keys").count(); if (n1 < 1) { console.log("no key list after adding a key"); process.exit(1); }
  await p.getByTitle("キーを消す / delete key").first().click(); await p.waitForTimeout(100); }
// group instance is not 'missing plugin'; its inner parameters are editable overrides
await p.locator("[data-node=w2]").click({ position: { x: 40, y: 10 } });
const insp = await p.locator("body").innerText();
if (insp.includes("Missing plugin")) { console.log("group flagged as missing plugin"); process.exit(1); }
if (!insp.includes("s.freq")) { console.log("group override params not shown"); process.exit(1); }
const gs = await p.getByTestId("scope-time").innerText(); if (!gs.includes("w2.out")) { console.log("scope for group", gs); process.exit(1); }
const gd = await p.locator("[data-debug-node=w2]").innerText(); if (!/out: \[16\]/.test(gd)) { console.log("debug for group", gd); process.exit(1); }
// library: a click must not add a node; drag & drop makes a dashed node that a click places (two steps)
const nb = await p.locator("[data-node]").count(); const clampBtn = p.getByTestId("library").getByRole("button", { name: "clamp" }).first();
await clampBtn.click(); await p.waitForTimeout(200);
if (await p.locator("[data-node]").count() !== nb) { console.log("library click must not add a node"); process.exit(1); }
{ const cvb = await p.getByTestId("node-canvas").boundingBox(); const dt = await p.evaluateHandle(() => new DataTransfer());
  await clampBtn.dispatchEvent("dragstart", { dataTransfer: dt });
  await p.getByTestId("node-canvas").dispatchEvent("dragover", { dataTransfer: dt, clientX: cvb.x + cvb.width / 2, clientY: cvb.y + cvb.height - 90 });
  await p.getByTestId("node-canvas").dispatchEvent("drop", { dataTransfer: dt, clientX: cvb.x + cvb.width / 2, clientY: cvb.y + cvb.height - 90 }); await p.waitForTimeout(250);
  if (await p.locator("[data-node]").count() !== nb) { console.log("the drop must only make a dashed node"); process.exit(1); }
  await p.mouse.move(cvb.x + cvb.width / 2, cvb.y + cvb.height - 90, { steps: 3 }); await p.mouse.click(cvb.x + cvb.width / 2, cvb.y + cvb.height - 90); await p.waitForTimeout(250); }
if (await p.locator("[data-node]").count() !== nb + 1) { console.log("library drag & drop add failed"); process.exit(1); }
// debug panel: ticks advance; live values appear
const t1 = Number((await p.getByTestId("debug-ticks").innerText()).match(/tick (\d+)/)[1]); await p.waitForTimeout(600);
const t2 = Number((await p.getByTestId("debug-ticks").innerText()).match(/tick (\d+)/)[1]);
if (!(t2 > t1)) { console.log("engine not ticking", t1, t2); process.exit(1); }
const probe = await p.locator("[data-debug-node=probeMix]").innerText(); if (!/length: 16\.000/.test(probe)) { console.log("probe", probe); process.exit(1); }
// self-test panel: run all checks
const tool = async (p, re) => { await p.getByTestId("side-tab-tools").click(); const v = await p.getByTestId("side-tool-select").evaluate((s, src) => [...s.options].find((o) => new RegExp(src).test(o.textContent)).value, re.source); await p.getByTestId("side-tool-select").selectOption(v); await p.waitForTimeout(100); };
await tool(p, /Self-test|セルフテスト/); await p.waitForTimeout(300);
try { await p.getByText("全機能テストを実行").click({ timeout: 5000 }); } catch (e) {
  console.log("self-test button not clickable:", await p.evaluate(() => { const t = document.querySelector("[data-testid=inspector-column]"); return t ? [...t.querySelectorAll("[role=tabpanel]")].map((e) => getComputedStyle(e).display + ":" + e.getBoundingClientRect().height + ":" + e.textContent.slice(0, 60)).join(" | ") + " || tabs=" + [...t.querySelectorAll("[role=tab]")].map((b) => b.getAttribute("aria-selected")).join(",") : "no inspector-column"; })); process.exit(1); }
await p.waitForFunction(() => /成功 \d+ \/ 失敗 \d+/.test(document.querySelector("[data-testid=selftest-summary]")?.textContent ?? ""), null, { timeout: 60000 });
const summary = await p.getByTestId("selftest-summary").innerText(); const list = await p.getByTestId("selftest-list").innerText();
console.log(summary); if (!/失敗 0/.test(summary)) { console.log(list); process.exit(1); }
await p.screenshot({ path: "smoke-4-selftest.png" });
// training panel: start -> progress text changes -> cancel -> start enabled again
await tool(p, /Training|学習/); await p.waitForTimeout(300);
await p.getByText("▶ 学習開始").click();
await p.waitForFunction(() => !document.body.innerText.includes("未開始 / idle"), null, { timeout: 30000 });
const running = await p.getByText("▶ 学習開始").isDisabled();
await p.getByText("■ 中止").click();
await p.waitForFunction(() => !document.querySelector("button")?.disabled || true);
await p.getByText("▶ 学習開始").waitFor({ state: "visible" });
await p.waitForFunction(() => { const b = [...document.querySelectorAll("button")].find((x) => x.textContent?.includes("学習開始")); return b && !b.disabled; }, null, { timeout: 30000 });
await p.screenshot({ path: "smoke-3.png" });
console.log(JSON.stringify({ nodes, errors, running }));
await b.close(); srv.close();
if (nodes < 4 || !running || errors.length) process.exit(1);
