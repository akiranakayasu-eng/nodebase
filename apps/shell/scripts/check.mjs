// check.mjs — チェック役の通し試験 / Independent end-to-end checks for the nodebase editor (real Chromium).
// 1) theme × size matrix: dark/light colours, contrast, overflow, clipping, fit button vs nodes, scrollbar colour-scheme
// 2) scope: several traces, no NaN, moving
// 3) operation flows: connect / duplicate / cycle / replace, delete + undo/redo, typing safety, drag = 1 undo step,
//    click-to-edit parameter, engine state kept when a parameter changes, save → open round trip, unknown plugin kept, broken files
// Every failure is collected and printed together; exit 1 if any.
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
const root = path.resolve("dist/renderer");
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
const srv = createServer(async (q, r) => { try { const f = path.join(root, q.url === "/" ? "index.html" : q.url.split("?")[0]); r.setHeader("content-type", types[path.extname(f)] ?? "application/octet-stream"); r.end(await readFile(f)); } catch { r.statusCode = 404; r.end(); } }).listen(0);
const url = `http://localhost:${srv.address().port}/`;
const b = await chromium.launch();
const fails = []; const fail = (m) => { fails.push(m); console.log("FAIL", m); };
let section = "";
const errors = [];
async function open(w, h, theme = "dark") {
  const p = await b.newPage({ viewport: { width: w, height: h } }); await p.addInitScript(() => { if (localStorage.getItem("nodebase-lang") === null) localStorage.setItem("nodebase-lang", "both"); if (localStorage.getItem("nodebase-minimap") === null && !localStorage.getItem("nb-test-minimap-default")) localStorage.setItem("nodebase-minimap", "off"); }); if (!process.env.NB_GUIDE) await p.addInitScript(() => localStorage.setItem("nodebase-guide-done", "1"));
  p.setDefaultTimeout(6000);
  p.on("pageerror", (e) => errors.push(`[${section}] ${e}`)); p.on("console", (m) => { if (m.type() === "error") errors.push(`[${section}] ${m.text()}`); });
  await p.goto(url); await p.waitForSelector("[data-testid=node-canvas]"); await p.waitForTimeout(400);
  // Four working modes (names like an app's) so every sweep also covers the Header's mode switch.
  await p.evaluate(() => window.nodebaseWorkspaces?.register("check", [{ id: "u", ja: "単体", en: "Unit", areas: { main: ["canvas"], left: ["library"], right: ["inspector"], bottom: ["scope"] } }, { id: "i", ja: "設置", en: "Install", areas: { main: ["canvas"], left: ["library"], right: ["inspector"], bottom: ["scope"] } }, { id: "s", ja: "演出", en: "Show", areas: { main: ["canvas"], right: ["inspector"], bottom: ["scope"] } }, { id: "l", ja: "本番", en: "Live", areas: { main: ["canvas"], right: ["inspector"], bottom: ["scope"] } }])); await p.waitForTimeout(300);
  if (theme === "light") { await p.evaluate(() => window.dispatchEvent(new Event("nodebase:preferences"))); await p.getByTestId("prefs-cat-language").click(); await p.getByTestId("pref-theme").click(); await p.getByTestId("pref-theme-opt-light").click(); await p.waitForTimeout(150); await p.keyboard.press("Escape"); await p.waitForTimeout(150); }
  return p;
}
const guard = async (name, f) => { section = name; try { await f(); } catch (e) { fail(`${name}: test aborted: ${String(e).split("\n")[0]}`); } };

// ---------- 1) theme × size matrix ----------
const inPage = () => {
  const parse = (c) => { const m = c.match(/[\d.]+/g).map(Number); const k = /^color\(srgb/.test(c) ? 255 : 1; /* color-mix() computes to color(srgb 0..1 …) */ return { r: m[0] * k, g: m[1] * k, b: m[2] * k, a: m.length > 3 ? m[3] : 1 }; };
  const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const lum = (c) => 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
  const ratio = (a, b2) => { const x = lum(a), y = lum(b2); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const bgOf = (el) => { const layers = []; for (let e = el; e; e = e.parentElement) { const c = parse(getComputedStyle(e).backgroundColor); if (c.a > 0) { layers.push(c); if (c.a >= 1) break; } }
    let base = { r: 255, g: 255, b: 255 }; for (const c of layers.reverse()) base = { r: c.r * c.a + base.r * (1 - c.a), g: c.g * c.a + base.g * (1 - c.a), b: c.b * c.a + base.b * (1 - c.a) }; return base; };
  const out = { overflow: [], hscroll: [], clipped: [], contrast: [], lightInDark: [], scheme: [], doc: null, fitOverlap: [], canvasH: 0, scopeBottom: 0, theme: "" };
  const root = document.querySelector("#root > div"); out.theme = getComputedStyle(root).colorScheme;
  out.doc = { sw: document.documentElement.scrollWidth - innerWidth, sh: document.documentElement.scrollHeight - innerHeight };
  const canvas = document.querySelector("[data-testid=node-canvas]"); out.canvasH = canvas.getBoundingClientRect().height;
  out.scopeBottom = document.querySelector("[data-testid=scope]").getBoundingClientRect().bottom - innerHeight;
  const fit = [...document.querySelectorAll("button")].find((x) => x.textContent.includes("全体表示"))?.getBoundingClientRect();
  if (fit) for (const n of document.querySelectorAll("[data-node]")) { const r = n.getBoundingClientRect(); if (r.left < fit.right && r.right > fit.left && r.top < fit.bottom && r.bottom > fit.top) out.fitOverlap.push(n.getAttribute("data-node")); }
  const desc = (e) => `${e.tagName.toLowerCase()}${e.getAttribute("data-testid") ? "[" + e.getAttribute("data-testid") + "]" : ""}:${(e.textContent || "").trim().slice(0, 18)}`;
  for (const e of document.querySelectorAll("#root *")) {
    const cs = getComputedStyle(e); const r = e.getBoundingClientRect();
    const scrolls = /(auto|scroll)/.test(cs.overflowX + cs.overflowY);
    if (scrolls && cs.colorScheme !== out.theme) out.scheme.push(desc(e));
    if (e.closest("svg") && e.tagName !== "svg") { /* svg text contrast below */ } else if (/(auto|scroll|hidden)/.test(cs.overflowX) && e.scrollWidth > e.clientWidth + 1 && cs.textOverflow !== "ellipsis" && e.tagName !== "svg" && !(typeof e.className === "string" && e.className.includes("react-flow"))) out.hscroll.push(`${desc(e)} ${e.scrollWidth}>${e.clientWidth}`);
    if (e.closest("svg") && e.tagName !== "svg") continue;
    // clipped text (own text nodes only)
    const own = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()); if (!own || r.width === 0) continue;
    if (e.closest("[aria-hidden=true]")) continue; // a hidden measuring row (SubTabs) is not drawn, so it cannot be clipped
    { let fx = false; for (let a = e; a; a = a.parentElement) if (getComputedStyle(a).position === "fixed") { fx = true; break; } if (fx) continue; } // a fixed-position menu is not clipped by its area; ops.mjs checks it stays inside the window
    for (let a = e.parentElement; a && a.id !== "root"; a = a.parentElement) { const ac = getComputedStyle(a); if (ac.overflowX === "visible" && ac.overflowY === "visible") continue;
      const ar = a.getBoundingClientRect(); const vy = /(auto|scroll)/.test(ac.overflowY);
      if (r.left < ar.left - 1 || r.right > ar.right + 1 || (!vy && (r.top < ar.top - 1 || r.bottom > ar.bottom + 1))) out.clipped.push(`${desc(e)} in ${desc(a)} r=${[r.left,r.top,r.right,r.bottom].map(Math.round)} a=${[ar.left,ar.top,ar.right,ar.bottom].map(Math.round)}`); break; }
    // contrast
    const fg = parse(cs.color); const bg = bgOf(e); const k = ratio(fg, bg); const px = parseFloat(cs.fontSize); const large = px >= 24 || (px >= 18.66 && Number(cs.fontWeight) >= 700);
    if (k < (large ? 3 : 4.5)) out.contrast.push(`${desc(e)} ${k.toFixed(2)}`);
  }
  for (const t of document.querySelectorAll("[data-node] text")) { const rect = t.closest("[data-node]").querySelector("rect"); if (!rect) continue; const bg = parse(getComputedStyle(rect).fill); const k = ratio(parse(getComputedStyle(t).fill), bg); if (k < 4.5) out.contrast.push(`svg:${t.textContent.slice(0, 12)} ${k.toFixed(2)}`); }
  for (const e of document.querySelectorAll("#root div, #root input, #root svg")) { const r = e.getBoundingClientRect(); if (r.width * r.height < 400) continue; if (e.classList.contains("nb-head")) continue; /* a node family's band is dark on both themes on purpose (white text) */ const c = parse(getComputedStyle(e).backgroundColor); if (c.a < 0.5) continue; const L = lum(c);
    if (out.theme === "dark" && L > 0.35) out.lightInDark.push(`${desc(e)} L=${L.toFixed(2)}`); if (out.theme === "light" && L < 0.2) out.lightInDark.push(`${desc(e)} L=${L.toFixed(2)}`); }
  return out;
};
await guard("matrix", async () => {
  let pages = 0;
  for (const theme of ["dark", "light"]) for (const h of [600, 800, 1000]) for (const w of [900, 1024, 1180, 1280, 1440, 1600, 1920]) {
    const p = await open(w, h, theme); pages++; const o = await p.evaluate(inPage); const tag = `${theme} ${w}x${h}`;
    if (o.theme !== theme) fail(`${tag}: colour-scheme is "${o.theme}"`);
    if (o.doc.sw > 0 || o.doc.sh > 0) fail(`${tag}: page scrolls (${o.doc.sw}px wide, ${o.doc.sh}px tall)`);
    if (o.canvasH < 200) fail(`${tag}: node canvas only ${Math.round(o.canvasH)}px tall`);
    if (o.scopeBottom > 1) fail(`${tag}: scope panel runs ${Math.round(o.scopeBottom)}px below the window`);
    if (o.fitOverlap.length) fail(`${tag}: the "全体表示" button covers node(s) ${o.fitOverlap.join(",")}`);
    for (const x of [...new Set(o.hscroll)].slice(0, 4)) fail(`${tag}: horizontal overflow ${x}`);
    for (const x of [...new Set(o.clipped)].slice(0, 4)) fail(`${tag}: text clipped ${x}`);
    if (w === 1280 && h === 800) {
      for (const x of [...new Set(o.contrast)].slice(0, 8)) fail(`${tag}: low contrast ${x}`);
      for (const x of [...new Set(o.lightInDark)].slice(0, 6)) fail(`${tag}: wrong-theme background ${x}`);
      for (const x of [...new Set(o.scheme)].slice(0, 4)) fail(`${tag}: scrollbar colour-scheme not following the theme ${x}`);
      await p.screenshot({ path: `check-${theme}-${w}x${h}.png` });
    }
    await p.close();
  }
  console.log("matrix pages:", pages);
});

// ---------- 2) scope ----------
await guard("scope", async () => {
  const p = await open(1440, 900);
  for (const id of ["lfo", "mix", "param", "w2", "counter"]) {
    await p.locator(`[data-node="${id}"]`).click({ position: { x: 40, y: 10 } }); await p.waitForTimeout(900);
    const pts = await p.locator("[data-testid=scope-trace]").evaluateAll((els) => els.map((e) => e.getAttribute("d")));
    if (!pts.length) { fail(`scope ${id}: no trace drawn`); continue; }
    if (pts.some((s) => /NaN|Infinity/.test(s))) fail(`scope ${id}: trace contains NaN/Infinity`);
    if (id === "lfo" && pts.length < 2) fail(`scope lfo: ${pts.length} trace(s) for a 16-channel bundle (flat average?)`);
    if (id === "lfo") { const ys = new Set([...pts[0].matchAll(/[ML]\S+ (\S+)/g)].map((q) => q[1])); if (ys.size < 5) fail(`scope lfo: first trace is flat (${ys.size} distinct heights)`); }
  }
  await p.close();
});

// ---------- 3) operation flows on a small graph ----------
const TG = { schemaVersion: 1, plugins: [], assets: [], groups: [],
  nodes: [
    { id: "a", type: "std.const", pos: [0, 0], params: { value: 1 } },
    { id: "c1", type: "std.clamp", pos: [300, 0], params: {} },
    { id: "c2", type: "std.clamp", pos: [300, 200], params: {} },
    { id: "ctr", type: "dummy.counter", pos: [0, 200], params: { modulo: 1000000000 } },
    { id: "ghost", type: "ghost.thing", pos: [600, 0], params: { k: 1 } },
  ], edges: [{ from: ["a", "out"], to: ["c1", "in"] }] };
const pickFile = async (p, text) => { const [fc] = await Promise.all([p.waitForEvent("filechooser"), p.getByRole("button", { name: "開く / Open", exact: true }).click()]); await fc.setFiles({ name: "g.json", mimeType: "application/json", buffer: Buffer.from(text) }); await p.waitForTimeout(150); if (await p.getByTestId("replace-dialog").count()) await p.getByTestId("replace-confirm").click(); /* unsaved changes: replace */ await p.waitForTimeout(350); };
const loadTG = async (p, g = TG) => { await pickFile(p, JSON.stringify(g)); await p.locator(".uw-pa-fit").click(); await p.waitForTimeout(200); };
const nodeCount = (p) => p.locator("[data-node]").count();
const edgeCount = (p) => p.locator(".react-flow__edge-path").count();
const port = async (p, id, side, idx) => p.locator(`[data-node="${id}"]`).evaluate((g, a) => { const cs = [...g.querySelectorAll(a.side === "in" ? ".react-flow__handle.target" : ".react-flow__handle.source")]; const r = cs[a.idx].getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, { side, idx });
const wire = async (p, from, to) => { const a = await port(p, from, "out", 0); const t = await port(p, to, "in", 0); await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.mouse.move((a.x + t.x) / 2, (a.y + t.y) / 2, { steps: 4 }); await p.mouse.move(t.x, t.y, { steps: 4 }); await p.mouse.up(); await p.waitForTimeout(120); };
const click = (p, id) => p.locator(`[data-node="${id}"]`).click({ position: { x: 40, y: 8 } });
const keys = async (p, k) => { await p.keyboard.press(k); await p.waitForTimeout(120); };

await guard("connect", async () => {
  const p = await open(1440, 900); await loadTG(p);
  if (await nodeCount(p) !== 5) fail(`load: expected 5 nodes, got ${await nodeCount(p)}`);
  const e0 = await edgeCount(p);
  await wire(p, "c1", "c2"); const e1 = await edgeCount(p); if (e1 !== e0 + 1) fail(`connect c1→c2: edges ${e0} → ${e1}`);
  await keys(p, "ControlOrMeta+z"); if (await edgeCount(p) !== e0) fail("undo of connect did not remove the edge");
  await keys(p, "ControlOrMeta+Shift+z"); if (await edgeCount(p) !== e1) fail("redo of connect did not restore the edge");
  await wire(p, "c1", "c2"); if (await edgeCount(p) !== e1) fail(`connecting the same ports twice added a duplicate edge (${await edgeCount(p)})`);
  await wire(p, "c2", "c1"); if (await edgeCount(p) !== e1) fail(`a cycle c1→c2→c1 was accepted (${await edgeCount(p)} edges)`);
  if (await p.getByTestId("engine-error").count()) fail("a cycle made the engine show an error instead of being refused");
  await wire(p, "a", "c2"); if (await edgeCount(p) !== e1) fail(`connecting a second source to an occupied input should replace the old edge (edges now ${await edgeCount(p)}, expected ${e1})`);
  await p.close();
});
await guard("delete-undo", async () => {
  const p = await open(1440, 900); await loadTG(p); await wire(p, "c1", "c2");
  const n0 = await nodeCount(p), e0 = await edgeCount(p);
  await click(p, "c2"); await keys(p, "Delete");
  if (await nodeCount(p) !== n0 - 1 || await edgeCount(p) !== e0 - 1) fail(`Delete of a connected node: nodes ${n0}→${await nodeCount(p)}, edges ${e0}→${await edgeCount(p)}`);
  await keys(p, "ControlOrMeta+z"); if (await nodeCount(p) !== n0 || await edgeCount(p) !== e0) fail("undo of Delete did not restore node and edge");
  await keys(p, "ControlOrMeta+Shift+z"); if (await nodeCount(p) !== n0 - 1) fail("redo of Delete did not remove the node again");
  await p.close();
});
await guard("typing-safety", async () => {
  const p = await open(1440, 900); await loadTG(p); await click(p, "a"); const n0 = await nodeCount(p);
  const f = p.getByPlaceholder("種類を検索 / Filter"); await f.click(); await f.type("xy"); await keys(p, "Backspace"); await keys(p, "Backspace"); await keys(p, "Delete");
  if (await nodeCount(p) !== n0) fail(`Backspace/Delete typed in the filter box deleted the selected node (${n0} → ${await nodeCount(p)})`);
  await p.close();
});
await guard("drag-one-undo", async () => {
  const p = await open(1440, 900); await loadTG(p);
  const before = await p.locator('[data-node="a"]').boundingBox();
  await p.mouse.move(before.x + 40, before.y + 8); await p.mouse.down(); await p.mouse.move(before.x + 200, before.y + 120, { steps: 12 }); await p.mouse.up(); await p.waitForTimeout(100);
  const moved = await p.locator('[data-node="a"]').boundingBox(); if (Math.abs(moved.x - before.x) < 50) fail("dragging a node did not move it");
  await keys(p, "ControlOrMeta+z"); const after = await p.locator('[data-node="a"]').boundingBox();
  if (Math.abs(after.x - before.x) > 1 || Math.abs(after.y - before.y) > 1) fail(`one undo after one drag did not return the node (off by ${Math.round(after.x - before.x)},${Math.round(after.y - before.y)})`);
  await p.close();
});
await guard("param-edit", async () => {
  const p = await open(1440, 900); await loadTG(p); await click(p, "a");
  const val = () => p.locator("body").innerText();
  await p.getByRole("button", { name: "1", exact: true }).first().click(); const inp = p.locator("input:focus"); await inp.fill("5"); await keys(p, "Enter");
  if (!(await p.getByRole("button", { name: "5", exact: true }).count())) fail("click-to-edit: value did not become 5 after Enter");
  await keys(p, "ControlOrMeta+z"); if (await p.getByRole("button", { name: "5", exact: true }).count()) fail("undo of a parameter edit did not restore the old value");
  // engine state must survive a parameter edit (time/state not reset)
  await p.waitForTimeout(500); const read = async () => Number((await p.locator("[data-debug-node=ctr]").innerText()).match(/out: ([\d.]+)/)?.[1]);
  const v1 = await read(); await p.getByRole("button", { name: "1", exact: true }).first().click(); await p.locator("input:focus").fill("3"); await keys(p, "Enter"); const v2 = await read();
  if (!(v1 > 5)) fail(`counter not running (${v1})`); else if (!(v2 >= v1)) fail(`editing a parameter reset the running engine: counter ${v1} → ${v2}`);
  await p.close();
});
await guard("save-open", async () => {
  const p = await open(1440, 900); await loadTG(p);
  const save = async () => { const [dl] = await Promise.all([p.waitForEvent("download"), p.locator(".nb-topbar").getByRole("button", { name: "保存 / Save", exact: true }).click()]); return readFile(await dl.path(), "utf8"); };
  const bx = await p.locator('[data-node="a"]').boundingBox(); await p.mouse.move(bx.x + 40, bx.y + 8); await p.mouse.down(); await p.mouse.move(bx.x + 90, bx.y + 60, { steps: 6 }); await p.mouse.up();
  const s1 = await save(); const g1 = JSON.parse(s1);
  if (!g1.nodes.some((n) => n.type === "ghost.thing" && n.params.k === 1)) fail("save dropped the node of an unregistered plugin");
  const posA = g1.nodes.find((n) => n.id === "a").pos; if (posA[0] === 0 && posA[1] === 0) fail("saved position of the dragged node is unchanged");
  await click(p, "c2"); await keys(p, "Delete"); await pickFile(p, s1);
  if (await nodeCount(p) !== 5) fail(`open after save: expected 5 nodes, got ${await nodeCount(p)}`);
  const s2 = await save(); if (s2 !== s1) fail("save → open → save is not identical");
  await click(p, "ghost"); const t = await p.locator("body").innerText(); if (!t.includes("Missing plugin")) fail("unregistered node does not say Missing plugin"); if (!(await p.locator('[data-node="ghost"]').textContent()).includes("⚠")) fail("unregistered node has no ⚠ mark");
  await p.close();
});
await guard("broken-files", async () => {
  const p = await open(1440, 900); await loadTG(p); const n0 = await nodeCount(p);
  const bad = { "not json": "not json", null: "null", array: "[]", "nodes not array": '{"nodes":3}', "node without id": '{"nodes":[{"type":"std.const"}]}', "dangling edge": '{"nodes":[{"id":"a","type":"std.const"}],"edges":[{"from":["a","out"],"to":["zz","in"]}]}', "newer version": '{"schemaVersion":99}' };
  for (const [name, text] of Object.entries(bad)) {
    await pickFile(p, text);
    if (!(await p.getByTestId("open-error").count())) fail(`broken file (${name}): no error message shown`);
    if (await nodeCount(p) !== n0) fail(`broken file (${name}): the open graph changed (${n0} → ${await nodeCount(p)})`);
    if (await p.getByTestId("engine-error").count()) fail(`broken file (${name}): engine error shown`);
  }
  // a minimal valid file (no pos/params) opens
  await pickFile(p, '{"nodes":[{"id":"a","type":"std.const"}]}'); if (await nodeCount(p) !== 1) fail("a minimal valid file did not open");
  await p.close();
});

await b.close(); srv.close();
fails.push(...[...new Set(errors)].slice(0, 10).map((e) => `console/page error ${e}`));
console.log(JSON.stringify({ failCount: fails.length }));
if (fails.length) { console.log("---- SUMMARY ----"); for (const f of fails) console.log("FAIL", f); process.exit(1); }
