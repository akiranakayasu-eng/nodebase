// Sweep: every demo node is selected once (no "Missing plugin", NaN, undefined, error text), and the layout is
// checked at many widths (no page overflow, every node inside the canvas after "fit").
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
const root = path.resolve("dist/renderer");
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
const srv = createServer(async (q, r) => { try { const f = path.join(root, q.url === "/" ? "index.html" : q.url.split("?")[0]); r.setHeader("content-type", types[path.extname(f)] ?? "application/octet-stream"); r.end(await readFile(f)); } catch { r.statusCode = 404; r.end(); } }).listen(0);
const port = srv.address().port;
const b = await chromium.launch(); const fails = [];
const errors = [];
for (const w of [900, 1024, 1180, 1280, 1440, 1600, 1920]) {
  const p = await b.newPage({ viewport: { width: w, height: 800 } }); await p.addInitScript(() => { if (localStorage.getItem("nodebase-lang") === null) localStorage.setItem("nodebase-lang", "both"); if (localStorage.getItem("nodebase-minimap") === null && !localStorage.getItem("nb-test-minimap-default")) localStorage.setItem("nodebase-minimap", "off"); }); if (!process.env.NB_GUIDE) await p.addInitScript(() => localStorage.setItem("nodebase-guide-done", "1"));
  p.on("pageerror", (e) => errors.push(`${w}: ${e}`)); p.on("console", (m) => { if (m.type() === "error") errors.push(`${w}: ${m.text()}`); });
  await p.goto(`http://localhost:${port}/`); await p.waitForSelector("[data-testid=node-canvas]"); await p.waitForTimeout(400);
  const ov = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (ov > 0) fails.push(`${w}px: page overflows by ${ov}px`);
  const cb = await p.getByTestId("node-canvas").boundingBox();
  const boxes = await p.locator("[data-node]").evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { id: e.getAttribute("data-node"), x: r.x, y: r.y, r: r.right, b: r.bottom }; }));
  for (const n of boxes) if (n.x < cb.x - 1 || n.y < cb.y - 1 || n.r > cb.x + cb.width + 1 || n.b > cb.y + cb.height + 1) fails.push(`${w}px: node ${n.id} outside the canvas after fit`);
  if (w === 1280) { // select each node once
    const ids = boxes.map((n) => n.id);
    for (const id of ids) {
      await p.locator(`[data-node="${id}"]`).click({ position: { x: 30, y: 8 } }); await p.waitForTimeout(80);
      const t = await p.locator("body").innerText();
      for (const bad of ["Missing plugin", "NaN", "undefined", "[object Object]"]) if (t.includes(bad)) fails.push(`select ${id}: page shows "${bad}"`);
      if (await p.getByTestId("engine-error").count()) fails.push(`select ${id}: engine-error shown`);
    }
  }
  if (w === 1280) await p.screenshot({ path: "sweep-1280.png" });
  await p.close();
}
await b.close(); srv.close();
fails.push(...errors.map((e) => `console/page error ${e}`));
console.log(JSON.stringify({ fails }, null, 1));
if (fails.length) process.exit(1);
