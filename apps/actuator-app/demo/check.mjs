// nodebase のパネルが ui-core の配置に載り、操作・保存・再読み込みで保たれるか（画面なし）。 Headless check of the bridge demo.
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { extname, join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const dist = join(dirname(fileURLToPath(import.meta.url)), "dist");
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm" };
const srv = createServer((q, r) => { const f = join(dist, q.url === "/" ? "index.html" : q.url.split("?")[0]); if (!existsSync(f)) { r.statusCode = 404; r.end(); return; } r.setHeader("content-type", types[extname(f)] ?? "application/octet-stream"); r.end(readFileSync(f)); }).listen(0);
const url = `http://localhost:${srv.address().port}/`;
const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 1400, height: 800 } })).newPage();
const errs = []; p.on("pageerror", (e) => errs.push(String(e))); p.on("console", (m) => m.type() === "error" && errs.push(m.text()));
const fail = (m) => { console.log("FAIL", m, errs); process.exit(1); };
await p.goto(url); await p.waitForSelector("[data-node]");
const n = await p.locator("[data-node]").count(); if (n < 12) fail(`canvases show ${n} nodes`);
// two editors, two different graphs, one inspector that follows the active editor
if ((await p.locator("[data-editor]").count()) !== 2) fail("expected two node editors");
await p.locator("[data-editor=canvas-b] [data-node=l2]").click({ position: { x: 30, y: 10 } });
await p.waitForFunction(() => document.querySelector("[data-testid=inspector-of]")?.getAttribute("data-active") === "canvas-b" && document.body.innerText.includes("l2"), null, { timeout: 3000 }).catch(() => fail("inspector did not follow editor B"));
await p.locator("[data-editor=canvas] [data-node=lfo]").click({ position: { x: 40, y: 10 } });
await p.waitForFunction(() => document.querySelector("[data-testid=inspector-of]")?.getAttribute("data-active") === "canvas" && document.body.innerText.includes("lfo"), null, { timeout: 3000 }).catch(() => fail("inspector did not follow editor A"));
// editing in B must not touch A's graph
const sep = await p.evaluate(() => { const e = window.__demo.editors; return [e.canvas.graph.nodes.length, e["canvas-b"].graph.nodes.length]; }); if (sep[1] !== 2 || sep[0] < 10) fail(`graphs not separate ${sep}`);
const tabs = await p.locator(".uw-tab").allInnerTexts(); if (!(tabs.includes("Canvas A") && tabs.includes("Canvas B") && tabs.includes("Inspector"))) fail(`tabs ${tabs}`);
const bb = async (sel) => JSON.stringify(await p.locator(sel).first().boundingBox());
console.log("boxes lfo", await bb("[data-node=lfo]"), "body", await bb(".uw-body"), "svg", await bb(".uw-body svg"), "area", await bb(".uw-area"));
await p.locator("[data-node=lfo]").click({ position: { x: 40, y: 10 }, timeout: 4000 }).catch(() => fail("cannot click lfo"));
await p.waitForFunction(() => document.body.innerText.includes("testlab.lfo") || document.body.innerText.includes("lfo"), null, { timeout: 3000 }).catch(() => fail("inspector did not show the selected node"));
// ONE undo: edits in two documents are undone in the order they were made, each by its own owner
{ const r = await p.evaluate(() => { const d = window.__demo; const A = d.editors.canvas, B = d.editors["canvas-b"];
    const a0 = A.graph.nodes.find((n) => n.id === "lfo").pos.slice(), b0 = B.graph.nodes.find((n) => n.id === "l2").pos.slice();
    A.history.moveNode("lfo", [a0[0] + 50, a0[1]]); B.history.moveNode("l2", [b0[0] + 70, b0[1]]);
    const moved = [A.graph.nodes.find((n) => n.id === "lfo").pos[0] - a0[0], B.graph.nodes.find((n) => n.id === "l2").pos[0] - b0[0]];
    const o1 = d.one.undo(); const afterFirst = [A.graph.nodes.find((n) => n.id === "lfo").pos[0] - a0[0], B.graph.nodes.find((n) => n.id === "l2").pos[0] - b0[0]];
    const o2 = d.one.undo(); const afterSecond = [A.graph.nodes.find((n) => n.id === "lfo").pos[0] - a0[0], B.graph.nodes.find((n) => n.id === "l2").pos[0] - b0[0]];
    return { moved, o1, afterFirst, o2, afterSecond }; });
  if (JSON.stringify(r) !== JSON.stringify({ moved: [50, 70], o1: "second", afterFirst: [50, 0], o2: "main", afterSecond: [0, 0] })) fail("one undo order wrong: " + JSON.stringify(r)); }
// the canvas view (pan/zoom) must survive the re-mount that a divider drag causes
await p.mouse.move(300, 400); await p.mouse.wheel(0, -300); await p.waitForTimeout(150);
const viewT = async () => p.locator("[data-node=lfo]").first().getAttribute("transform");
const nodeBox = async () => JSON.stringify(await p.locator("[data-node=lfo]").first().boundingBox());
const zoomedBox = await nodeBox();
// drag the divider: the layout is accepted by the core and saved into graph.app.demo.layout
const dv = await p.locator(".uw-divider[data-path=\"\"]").first().boundingBox();
await p.mouse.move(dv.x + 2, dv.y + 100); await p.mouse.down(); await p.mouse.move(dv.x - 200, dv.y + 100, { steps: 6 }); await p.mouse.up();
await p.waitForTimeout(200);
const afterBox = JSON.parse(await nodeBox()), zb = JSON.parse(zoomedBox);
if (Math.abs(afterBox.width - zb.width) > 1) fail(`zoom was lost by the divider drag: ${zb.width} -> ${afterBox.width}`);
const saved = await p.evaluate(() => window.__demo.project.app?.demo?.layout?.root?.ratio); if (!(saved < 0.65 && saved > 0.05)) fail(`ratio not saved: ${saved}`);
// reload: layout survives; unknown/broken layout resets to the standard one through the core
await p.reload(); await p.waitForSelector("[data-node]");
const r2 = await p.evaluate(() => window.__demo.api.layout.root.ratio); if (Math.abs(r2 - saved) > 1e-6) fail(`layout not restored ${r2} vs ${saved}`);
await p.evaluate(() => localStorage.setItem("nodebase-demo-layout", JSON.stringify({ version: 2, root: { tabs: "broken", active: 0, collapsed: false } })));
await p.reload(); await p.waitForSelector("[data-node]");
if ((await p.locator(".uw-tab").count()) !== 3) fail("broken layout was not reset to the standard layout");
// a layout from a NEWER version is not overwritten by the standard one
// a tab of an unknown kind is KEPT (not reset), so a missing plugin never costs the whole layout
await p.evaluate(() => localStorage.setItem("nodebase-demo-layout", JSON.stringify({ version: 2, root: { axis: "h", ratio: 0.5, a: { tabs: [{ id: "t1", kind: "canvas" }], active: 0, collapsed: false }, b: { tabs: [{ id: "t2", kind: "from-a-missing-plugin" }], active: 0, collapsed: false } } })));
await p.reload(); await p.waitForSelector("[data-node]");
if (!(await p.locator(".uw-tab").allInnerTexts()).includes("from-a-missing-plugin")) fail("unknown kind tab was not kept");
const newer = JSON.stringify({ version: 99, root: { tabs: ["canvas"], active: 0, collapsed: false } });
await p.evaluate((v) => localStorage.setItem("nodebase-demo-layout", v), newer);
await p.reload(); await p.waitForSelector("[data-node]");
await p.mouse.move(300, 400); await p.mouse.wheel(0, 100);
const dv2 = await p.locator(".uw-divider[data-path=\"\"]").first().boundingBox(); await p.mouse.move(dv2.x + 2, dv2.y + 100); await p.mouse.down(); await p.mouse.move(dv2.x - 100, dv2.y + 100, { steps: 4 }); await p.mouse.up(); await p.waitForTimeout(200);
if ((await p.evaluate(() => localStorage.getItem("nodebase-demo-layout"))) !== newer) fail("a too-new layout was overwritten");
if (errs.length) fail("console errors");
console.log("demo ok: panels mounted, layout saved/restored, broken layout reset"); await b.close(); srv.close();
