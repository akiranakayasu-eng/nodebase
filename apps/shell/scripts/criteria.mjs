// criteria.mjs — 基準表（docs/ui-criteria）の ID ごとに、実際の操作を窓なし Chromium で再生して ✓/✗ を出す。落ちても CI は止めない（現状の見える化）。
// Replays each criteria-table ID with real pointer/key events in headless Chromium and prints ✓/✗. Informational: never fails the build (use CRITERIA_STRICT=1 to fail on ✗).
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
const root = path.resolve("dist/renderer");
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm" };
const srv = createServer(async (q, r) => { try { const f = path.join(root, q.url === "/" ? "index.html" : q.url.split("?")[0]); r.setHeader("content-type", types[path.extname(f)] ?? "application/octet-stream"); r.end(await readFile(f)); } catch { r.statusCode = 404; r.end(); } }).listen(0);
const url = `http://localhost:${srv.address().port}/`;
const b = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const rows = [];
const check = async (id, name, f) => { let ok = false, detail = ""; try { const r = await f(); ok = !!r.ok; detail = r.detail ?? ""; } catch (e) { detail = `aborted: ${String(e).split("\n")[0].slice(0, 80)}`; } rows.push({ id, name, ok, detail }); console.log(ok ? "✓" : "✗", id, name, detail); };
async function open(w = 1400, h = 800) {
  const p = await b.newPage({ viewport: { width: w, height: h } }); p.setDefaultTimeout(5000);
  await p.addInitScript(() => { if (localStorage.getItem("nodebase-lang") === null) localStorage.setItem("nodebase-lang", "ja"); });
  await p.goto(url); await p.waitForSelector("[data-testid=node-canvas]"); await p.waitForTimeout(500); return p;
}
const nodeCount = (p) => p.locator(".react-flow__node").count();
const paneSpot = (p) => p.evaluate(() => { const pn = document.querySelector(".react-flow__pane"); const r = pn.getBoundingClientRect(); for (let y = r.bottom - 20; y > r.top; y -= 20) for (let x = r.right - 20; x > r.left; x -= 20) { const e = document.elementFromPoint(x, y); if (e && e.classList.contains("react-flow__pane")) return { x, y }; } return null; });
const pickNode = async (p, i = 0) => { const n = p.locator(".react-flow__node").nth(i); const bx = await n.boundingBox(); await p.mouse.click(bx.x + 20, bx.y + 8); return bx; };
const numBtn = (p) => p.locator("button").filter({ hasText: /^-?[0-9]+(\.[0-9]+)?$/ });

await check("N06a", "コピー・貼り付け（Ctrl+C/V）", async () => { const p = await open(); const n0 = await nodeCount(p); await pickNode(p, 1); await p.keyboard.press("Control+c"); await p.keyboard.press("Control+v"); await p.waitForTimeout(250); const n1 = await nodeCount(p); await p.close(); return { ok: n1 > n0, detail: `${n0}→${n1}` }; });
await check("N06b", "複製（Ctrl+D）", async () => { const p = await open(); const n0 = await nodeCount(p); await pickNode(p, 1); await p.keyboard.press("Control+d"); await p.waitForTimeout(250); const n1 = await nodeCount(p); await p.close(); return { ok: n1 > n0, detail: `${n0}→${n1}` }; });
await check("N01", "Ctrl+A で全ノード選択", async () => { const p = await open(); const sp = await paneSpot(p); await p.mouse.click(sp.x, sp.y); await p.keyboard.press("Control+a"); await p.waitForTimeout(250); const total = await nodeCount(p), sel = await p.locator(".react-flow__node.selected").count(); await p.close(); return { ok: sel === total && total > 0, detail: `${sel}/${total}` }; });
await check("N04a", "空きのダブルクリックで追加メニュー", async () => { const p = await open(); const sp = await paneSpot(p); await p.mouse.dblclick(sp.x, sp.y); await p.waitForTimeout(300); const ok = await p.locator("[role=dialog]").count() > 0; await p.close(); return { ok }; });
await check("N04b", "追加メニュー: 矢印キーで選び Enter で配置", async () => { const p = await open(); const sp = await paneSpot(p); await p.mouse.dblclick(sp.x, sp.y); await p.waitForTimeout(300); const n0 = await nodeCount(p); await p.keyboard.type("mix"); await p.keyboard.press("ArrowDown"); await p.keyboard.press("ArrowDown"); const moved = await p.evaluate(() => document.activeElement?.tagName === "BUTTON" || !!document.querySelector("[role=dialog] [aria-selected=true], [role=dialog] .active")); await p.keyboard.press("Enter"); await p.waitForTimeout(250); const n1 = await nodeCount(p); await p.close(); return { ok: moved && n1 > n0, detail: `矢印で移動=${moved}, ${n0}→${n1}` }; });
await check("N08", "ミニマップがある", async () => { const p = await open(); const ok = await p.locator(".react-flow__minimap").count() > 0; await p.close(); return { ok }; });
await check("N03", "ノードを線に重ねて離すと挿入", async () => { const p = await open(); const e = p.locator(".react-flow__edge").first(); const eb = await e.boundingBox(); const e0 = await p.locator(".react-flow__edge").count();
  const free = p.locator(".react-flow__node").last(); const fb = await free.boundingBox(); await p.mouse.move(fb.x + 20, fb.y + 8); await p.mouse.down(); await p.mouse.move(eb.x + eb.width / 2, eb.y + eb.height / 2, { steps: 10 }); await p.mouse.up(); await p.waitForTimeout(300); const e1 = await p.locator(".react-flow__edge").count(); await p.close(); return { ok: e1 === e0 + 1, detail: `線 ${e0}→${e1}` }; });
await check("R01", "数値を左右ドラッグで変える", async () => { const p = await open(); await pickNode(p, 1); await p.waitForTimeout(300); const nb = numBtn(p).first(); const bx = await nb.boundingBox(); const before = await nb.textContent(); await p.mouse.move(bx.x + bx.width / 2, bx.y + bx.height / 2); await p.mouse.down(); await p.mouse.move(bx.x + bx.width / 2 + 80, bx.y + bx.height / 2, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(200); const after = await numBtn(p).first().textContent().catch(() => before); await p.close(); return { ok: before !== after, detail: `${before}→${after}` }; });
await check("R02", "数値入力中に ↑ で増減", async () => { const p = await open(); await pickNode(p, 1); await p.waitForTimeout(300); await numBtn(p).first().click(); const v0 = await p.evaluate(() => document.activeElement?.value); await p.keyboard.press("ArrowUp"); const v1 = await p.evaluate(() => document.activeElement?.value); await p.close(); return { ok: v0 !== undefined && v0 !== v1, detail: `${v0}→${v1}` }; });
await check("R05", "型ごとの部品（スライダー・色・チェック）", async () => { const p = await open(); await pickNode(p, 1); await p.waitForTimeout(300); const n = await p.locator("input[type=range], input[type=color], input[type=checkbox]").count(); await p.close(); return { ok: n > 0, detail: `${n} 個` }; });
await check("R06", "複数選択で一括編集（混在表示）", async () => { const p = await open(); await pickNode(p, 1); await p.keyboard.down("Shift"); await pickNode(p, 2); await p.keyboard.up("Shift"); await p.waitForTimeout(300); const t = await p.evaluate(() => document.body.innerText); await p.close(); return { ok: /混在|mixed/i.test(t) }; });
await check("D11", "幅 320〜1920 でページが横にはみ出さない", async () => { const p = await open(); const bad = []; for (const w of [320, 480, 600, 768, 900, 1024, 1280, 1600, 1920]) { await p.setViewportSize({ width: w, height: 800 }); await p.waitForTimeout(150); const o = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); if (o > 0) bad.push(`${w}:+${o}`); } await p.close(); return { ok: bad.length === 0, detail: bad.join(" ") }; });
const pass = rows.filter((r) => r.ok).length;
const md = `# 基準表の確認結果 / Criteria check\n\n| ID | 項目 | 結果 | 詳細 |\n|---|---|---|---|\n${rows.map((r) => `| ${r.id} | ${r.name} | ${r.ok ? "✓" : "✗"} | ${r.detail} |`).join("\n")}\n\n${pass}/${rows.length} ✓\n`;
await writeFile("criteria-results.md", md); console.log(`\n${pass}/${rows.length} ✓ (results: criteria-results.md)`);
const p = await open(1400, 800); await p.screenshot({ path: "criteria-1400.png" });
await b.close(); srv.close(); process.exit(process.env.CRITERIA_STRICT && pass < rows.length ? 1 : 0);
