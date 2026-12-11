// UI check: every node in the demo graph, and every node type that can be added, is displayed without errors.
// Run after `npm run build:shell`, from apps/shell. Set CHROME_CHANNEL=chrome to use an installed Chrome.
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
const root = path.resolve("dist/renderer");
const mime = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
const srv = createServer(async (q, r) => { try { const f = path.join(root, q.url === "/" ? "index.html" : q.url.split("?")[0]); r.setHeader("content-type", mime[path.extname(f)] ?? "application/octet-stream"); r.end(await readFile(f)); } catch { r.statusCode = 404; r.end(); } }).listen(0);
const url = `http://localhost:${srv.address().port}/`;
const b = await chromium.launch(process.env.CHROME_CHANNEL ? { channel: process.env.CHROME_CHANNEL } : {});
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const fails = []; const fail = (what) => { if (!fails.includes(what)) fails.push(what); };
p.on("pageerror", (e) => fail(`page error: ${e}`));
p.on("console", (m) => { if (m.type() === "error" && !m.text().includes("favicon") && !m.text().includes("404")) fail(`console error: ${m.text()}`); });
const canvas = p.getByTestId("node-canvas");
const load = async () => { await p.goto(url); await canvas.waitFor(); await p.waitForTimeout(500); };
const ids = () => p.locator("[data-node]").evaluateAll((els) => els.map((e) => e.getAttribute("data-node")));

async function checkSelected(id, label) {
  const box = await p.locator(`[data-node="${id}"] rect`).first().boundingBox();
  await p.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await p.waitForTimeout(300);
  if (await p.getByText("Missing plugin").count()) fail(`${label}: "Missing plugin" is shown`);
  const row = await p.locator(`[data-debug-node="${id}"]`).innerText();
  const errors = await p.locator(`[data-debug-node="${id}"] [data-testid=node-error]`).allInnerTexts();
  if (errors.length) fail(`${label}: ${errors.join(" ")}`);
  const scope = await p.getByTestId("scope-time").innerText();
  const hasOutput = row.split("\n").length > 1;
  if (hasOutput && !scope.includes(`${id}.`)) fail(`${label}: the scope does not follow the selection (${scope})`);
  if (/: –/.test(row)) fail(`${label}: an output has no value (${row.replace(/\n/g, " ")})`);
}

// 1. the demo graph fits the canvas at startup
await load();
const view = await canvas.boundingBox();
const demo = await ids();
for (const id of demo) {
  const r = await p.locator(`[data-node="${id}"] rect`).first().boundingBox();
  if (r.x < view.x || r.y < view.y || r.x + r.width > view.x + view.width || r.y + r.height > view.y + view.height) fail(`startup: node ${id} is cut off`);
}
// 2. selecting each demo node
for (const id of demo) await checkSelected(id, `demo node ${id}`);
// 3. adding each node type from the add menu
const openMenu = async () => { await p.mouse.dblclick(view.x + 40, view.y + view.height - 110); await p.getByRole("dialog").waitFor(); };
await load(); await openMenu();
const types = await p.getByRole("dialog").locator("button").allInnerTexts();
for (const type of types) {
  await load(); const before = await ids(); await openMenu();
  await p.getByRole("dialog").getByRole("button", { name: type, exact: true }).click();
  await p.waitForTimeout(300);
  const added = (await ids()).find((i) => !before.includes(i));
  if (!added) { fail(`add ${type}: no node appeared`); continue; }
  await checkSelected(added, `added ${type}`);
}
// 4. Stop All halts the engine, and Run resumes it
await load();
const tick = async () => Number((await p.getByTestId("debug-ticks").innerText()).match(/tick (\d+)/)[1]);
await p.getByRole("button", { name: /全停止/ }).click(); await p.waitForTimeout(300);
const t1 = await tick(); await p.waitForTimeout(600); const t2 = await tick();
if (t2 !== t1) fail(`Stop all: the engine keeps running (tick ${t1} -> ${t2})`);
await p.getByRole("button", { name: "▶ 実行 / Run", exact: true }).click({ timeout: 3000 }).catch(() => fail("Stop all: no Run button to resume"));
await p.waitForTimeout(600);
if (!((await tick()) > t2)) fail("Stop all: Run does not resume the engine");
await b.close(); srv.close();
console.log(`checked ${demo.length} demo nodes and ${types.length} node types: ${fails.length} problem(s)`);
for (const f of fails) console.log("- " + f);
process.exit(fails.length ? 1 : 0);
