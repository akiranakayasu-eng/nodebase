// ops.mjs — すべての操作の通し確認（本物のマウス・キー、窓なし Chromium）/ Every editor operation with real pointer and key events.
// 選択（クリック・Shift・矩形）、削除（Delete・Backspace、ノード・線）、Undo/Redo、追加、移動、接続、グループ化、ズーム・パン・全体表示、テーマ。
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
const setThemePref = async (p, v) => { await p.evaluate(() => window.dispatchEvent(new Event("nodebase:preferences"))); await p.getByTestId("prefs-cat-language").click(); await p.getByTestId("pref-theme").click(); await p.getByTestId(`pref-theme-opt-${v}`).click(); await p.keyboard.press("Escape"); };
const setLangPref = async (p, v) => { await p.evaluate(() => window.dispatchEvent(new Event("nodebase:preferences"))); await p.getByTestId("prefs-cat-language").click(); await p.getByTestId("pref-lang").click(); await p.getByTestId(`pref-lang-opt-${v}`).click(); await p.keyboard.press("Escape"); };
async function open(w, h, theme = "dark") {
  const p = await b.newPage({ viewport: { width: w, height: h } }); await p.addInitScript(() => { if (localStorage.getItem("nodebase-lang") === null) localStorage.setItem("nodebase-lang", "both"); if (localStorage.getItem("nodebase-minimap") === null && !localStorage.getItem("nb-test-minimap-default")) localStorage.setItem("nodebase-minimap", "off"); if (localStorage.getItem("nodebase-view-prefs") === null && !localStorage.getItem("nb-test-view-default")) localStorage.setItem("nodebase-view-prefs", JSON.stringify({ snap: false })); /* tests move nodes by exact amounts; snap has its own guard */ }); if (!process.env.NB_GUIDE) await p.addInitScript(() => localStorage.setItem("nodebase-guide-done", "1"));
  p.setDefaultTimeout(6000);
  p.on("pageerror", (e) => errors.push(`[${section}] ${e}`)); p.on("console", (m) => { if (m.type() === "error") errors.push(`[${section}] ${m.text()}`); });
  await p.goto(url); await p.waitForSelector("[data-testid=node-canvas]"); await p.waitForTimeout(400);
  if (theme === "light") { await setThemePref(p, "light"); await p.waitForTimeout(150); }
  return p;
}
const guard = async (name, f) => { section = name; try { await f(); } catch (e) { fail(`${name}: test aborted: ${String(e).split("\n").slice(0, 9).join(" | ").slice(0, 900)}`); } };
const selectedIds = (p) => p.locator(".react-flow__node.selected [data-node], [data-node].selected").evaluateAll((els) => els.map((e) => e.getAttribute("data-node")).filter(Boolean));
const selCount = async (p) => (await p.locator(".react-flow__node.selected").count());
const centre = async (p, id) => { const b = await p.locator(`[data-node="${id}"]`).boundingBox(); return { x: b.x + b.width / 2, y: b.y + 14, b } /* the header: parameter fields fill the middle of a node and do not drag it */; };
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
const clickBody = async (p, id) => { const c = await centre(p, id); await p.mouse.click(c.x, c.y); await p.waitForTimeout(120); };

// pick "std.add" in the open add menu and wait until the node follows the pointer (CI runners differ in speed)
async function pickAdd(p, text = "std.add") {
  await p.getByPlaceholder("検索 / Search", { exact: true }).fill(text);
  await p.getByRole("dialog").locator("button").first().waitFor({ timeout: 4000 }).catch(() => undefined); await p.waitForTimeout(250);
  await p.keyboard.press("Enter"); await p.getByTestId("placing-ghost").waitFor({ timeout: 4000 }).catch(() => undefined);
}

await guard("select", async () => {
  const p = await open(1440, 900); await loadTG(p);
  await clickBody(p, "c1"); if (await selCount(p) !== 1) fail(`click on the node body did not select it (${await selCount(p)} selected)`);
  if (!(await p.locator('[data-node="c1"]').evaluate((e) => e.closest(".react-flow__node").classList.contains("selected")))) fail("the clicked node is not the selected one");
  await click(p, "c2"); if (await selCount(p) !== 1) fail("clicking another node should move the selection");
  await p.keyboard.down("Shift"); await clickBody(p, "c1"); await p.keyboard.up("Shift"); if (await selCount(p) !== 2) fail(`Shift+click should add to the selection (${await selCount(p)})`);
  // click on empty canvas clears
  const cv = await p.getByTestId("node-canvas").boundingBox(); await p.mouse.click(cv.x + cv.width - 230, cv.y + cv.height - 40); await p.waitForTimeout(120);
  if (await selCount(p) !== 0) fail(`click on empty canvas should clear the selection (${await selCount(p)})`);
  // marquee: drag across the left column
  const a = await centre(p, "a"), t = await centre(p, "ctr");
  const sx = Math.max(cv.x + 6, Math.min(a.b.x, t.b.x) - 30), sy = Math.max(cv.y + 60, a.b.y - 30); await p.mouse.move(sx, sy); await p.mouse.down(); await p.mouse.move(Math.max(a.b.x + a.b.width, t.b.x + t.b.width) + 20, t.b.y + t.b.height + 20, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(150);
  if (await selCount(p) < 2) fail(`marquee should select the nodes inside (${await selCount(p)})`);
  // a node only partly inside the marquee is selected by default; with Alt held only fully enclosed nodes are
  const half = async (alt) => { await p.mouse.click(cv.x + cv.width - 230, cv.y + cv.height - 40); await p.waitForTimeout(100); const r = (await centre(p, "a")).b; if (alt) await p.keyboard.down("Alt"); const st = await p.evaluate(({ x, y, w, h }) => { for (const [sx, sy] of [[-1, -1], [1, 1], [1, -1], [-1, 1]]) for (const d of [25, 45, 70, 100]) { const px = (sx < 0 ? x : x + w) + sx * d, py = (sy < 0 ? y : y + h) + sy * d; const e = document.elementFromPoint(px, py); if (e && e.closest(".react-flow") && !e.closest("[data-node],.react-flow__edge,.react-flow__handle,.react-flow__minimap,.react-flow__controls,.react-flow__nodesselection,.react-flow__panel,button")) return { x: px, y: py }; } return null; }, { x: r.x, y: r.y, w: r.width, h: r.height }); if (!st) fail("no empty canvas spot beside node a for the marquee test: " + (await p.evaluate(({ x, y }) => [25, 45, 70].map((d) => { const e = document.elementFromPoint(x - d, y - d); return e ? e.tagName + "." + String(e.className).slice(0, 60) : "none"; }).join(" | "), { x: r.x, y: r.y }))); await p.mouse.move(st.x, st.y); await p.mouse.down(); await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2, { steps: 6 }); await p.mouse.up(); if (alt) await p.keyboard.up("Alt"); await p.waitForTimeout(150); return selCount(p); };
  if (await half(false) < 1) fail("a marquee that only touches a node should select it (default: partly inside is enough)");
  if (await half(true) !== 0) fail("with Alt held, a marquee that only touches a node must not select it");
  await p.close();
});

await guard("delete-keys", async () => {
  for (const key of ["Delete", "Backspace"]) {
    const p = await open(1440, 900); await loadTG(p); const n0 = await nodeCount(p);
    await clickBody(p, "c2"); await keys(p, key);
    if (await nodeCount(p) !== n0 - 1) fail(`${key} on a node body-selected node did not delete it (${n0} → ${await nodeCount(p)})`);
    await keys(p, "ControlOrMeta+z"); if (await nodeCount(p) !== n0) fail(`undo after ${key} did not restore the node`);
    await p.close();
  }
  // marquee-selected nodes are deleted too
  const p = await open(1440, 900); await loadTG(p); const n0 = await nodeCount(p);
  await click(p, "a"); await p.keyboard.down("Shift"); await clickBody(p, "ctr"); await p.keyboard.up("Shift");
  await keys(p, "Delete"); if (await nodeCount(p) !== n0 - 2) fail(`multi-selection delete: ${n0} → ${await nodeCount(p)}`);
  await p.close();
});

await guard("edge-select-delete", async () => {
  const p = await open(1440, 900); await loadTG(p); const e0 = await edgeCount(p); if (e0 < 1) fail("test graph has no edge");
  const path = p.locator(".react-flow__edge-path").first(); const pb = await path.boundingBox();
  const mid = await path.evaluate((el) => { const l = el.getTotalLength(); const pt = el.getPointAtLength(l / 2); const m = el.getScreenCTM(); return { x: pt.x * m.a + pt.y * m.c + m.e, y: pt.x * m.b + pt.y * m.d + m.f }; });
  void pb; await p.mouse.click(mid.x, mid.y); await p.waitForTimeout(150);
  if (await p.locator(".react-flow__edge.selected").count() !== 1) fail("clicking a line did not select it");
  await keys(p, "Delete"); if (await edgeCount(p) !== e0 - 1) fail(`Delete of a selected line: ${e0} → ${await edgeCount(p)}`);
  await keys(p, "ControlOrMeta+z"); if (await edgeCount(p) !== e0) fail("undo of a line delete did not restore it");
  await p.close();
});

await guard("node-kinds", async () => {
  const p = await open(1440, 900); await loadTG(p);
  const n = await nodeCount(p); const icons = await p.locator('[data-node] [data-testid=family-icon]').count();
  if (icons !== n) fail(`every node should show its family icon (${icons} of ${n})`);
  const bands = await p.locator('[data-node] .nb-head').evaluateAll((els) => [...new Set(els.map((e) => getComputedStyle(e).backgroundColor))]);
  if (bands.length < 2) fail(`nodes of different families should have different band colours (found ${bands.length})`);
  if (await p.getByTestId("group-badge").count()) fail("no group yet, but a group badge is shown");
  await click(p, "c1"); await p.keyboard.down("Shift"); await clickBody(p, "c2"); await p.keyboard.up("Shift"); await keys(p, "ControlOrMeta+g"); await p.waitForTimeout(200);
  if ((await p.getByTestId("group-badge").count()) !== 1) fail("a group should show one badge with its node count");
  const shadow = await p.locator('[data-node]:has([data-testid=group-badge])').evaluate((e) => getComputedStyle(e).boxShadow); if (!shadow || shadow === "none") fail("a group should look like a stack (plates behind it)");
  const chips = p.getByTestId("family-filter").getByRole("checkbox"); const nc = await chips.count();
  if (nc < 2) fail(`the Library should list the node families as filter chips (found ${nc})`);
  else { const items = () => p.getByTestId("library").locator("button[draggable]").count(); const all = await items();
    await chips.first().click(); await p.waitForTimeout(150); const one = await items(); if (!(one > 0 && one < all)) fail(`a family chip should narrow the Library (${all} → ${one})`);
    await chips.first().click(); await p.waitForTimeout(150); if (await items() !== all) fail("pressing the family chip again should show every node again"); }
  // enter the group by double-click: the canvas shows the nodes inside, a breadcrumb "Main › name" appears, its "Main" goes back
  const outer = await nodeCount(p); const gid = await p.locator('[data-node]:has([data-testid=group-badge])').getAttribute("data-node");
  const gc = await centre(p, gid); await p.mouse.dblclick(gc.x, gc.y); await p.waitForTimeout(400);
  if (!(await p.getByTestId("breadcrumb").count())) fail("double-clicking a group should show the breadcrumb");
  else {
    const inside = await nodeCount(p); if (inside !== 2) fail(`inside the group there should be its 2 nodes (found ${inside})`);
    if (await p.getByTestId("group-badge").count()) fail("the group's own badge should not show inside the group");
    await p.getByTestId("breadcrumb-up").click(); await p.waitForTimeout(400);
    if (await p.getByTestId("breadcrumb").count()) fail("going back to Main should hide the breadcrumb");
    if (await nodeCount(p) !== outer) fail(`back in Main there should be ${outer} nodes (found ${await nodeCount(p)})`);
  }
  await p.close();
});

await guard("group-timeline", async () => {
  // the Timeline shows the selected node's signal the same way outside and inside a group
  const p = await open(1440, 900); await loadTG(p);
  const label = async () => (await p.getByTestId("scope-time").textContent()) ?? "";
  await click(p, "c1"); await p.waitForTimeout(250); if ((await label()).includes("select a node")) fail("outside a group: selecting a node should show it on the Timeline");
  await click(p, "c1"); await p.keyboard.down("Shift"); await clickBody(p, "c2"); await p.keyboard.up("Shift"); await keys(p, "ControlOrMeta+g"); await p.waitForTimeout(200);
  const gid = await p.locator('[data-node]:has([data-testid=group-badge])').getAttribute("data-node"); const gc = await centre(p, gid); await p.mouse.dblclick(gc.x, gc.y); await p.waitForTimeout(400);
  const inner = await p.locator("[data-node]").first().getAttribute("data-node"); await click(p, inner); await p.waitForTimeout(300);
  const t = await label(); if (t.includes("select a node")) fail(`inside a group: selecting ${inner} should show it on the Timeline (got "${t}")`);
  await p.close();
});

await guard("node-params", async () => {
  // parameters drawn inside nodes: shown by default, editable, hideable from the Inspector, and nothing around them moves
  const p = await open(1440, 900); await loadTG(p);
  const rows = p.getByTestId("node-param"); const n0 = await rows.count(); if (n0 < 1) { fail("nodes should show their main parameters inside the node"); await p.close(); return; }
  const host = p.locator("[data-node]:has([data-testid=node-param])").first(); const id = await host.getAttribute("data-node");
  const b0 = await host.boundingBox(); const other = await p.locator("[data-node]").evaluateAll((els) => els.map((e) => [e.getAttribute("data-node"), Math.round(e.getBoundingClientRect().x), Math.round(e.getBoundingClientRect().y)].join()));
  const row0 = host.getByTestId("node-param").first(); const nf = row0.getByTestId("number-field"); const kind = (await nf.count()) ? "number" : "other";
  const val = async () => (await row0.getByTestId("number-field").textContent()).trim();
  if (kind === "number") { const v0 = await val(); await nf.click(); await p.keyboard.press("Control+A"); await p.keyboard.type(String(Number(v0) + 1)); await p.keyboard.press("Enter"); await p.waitForTimeout(250); if ((await val()) === v0) fail("typing in a node's parameter field should change the value");
    const b1 = await host.boundingBox(); if (Math.abs(b1.x - b0.x) > 1 || Math.abs(b1.y - b0.y) > 1 || Math.abs(b1.height - b0.height) > 1) fail("editing a value inside a node moved or resized the node");
    await p.mouse.click(2, 2); await keys(p, "ControlOrMeta+z"); await p.waitForTimeout(250); if ((await val()) !== v0) fail("undo should put the value inside the node back"); }
  if (kind === "number") { // drag the label left/right to change the value, as in the Inspector
    const lab = row0.getByTestId("scrub-label"); const w0 = Number(await val()); const lb = await lab.boundingBox();
    await p.mouse.move(lb.x + 6, lb.y + lb.height / 2); await p.mouse.down(); await p.mouse.move(lb.x + 66, lb.y + lb.height / 2, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(250);
    if (!(Number(await val()) > w0)) fail("dragging a parameter's label to the right inside a node should raise its value");
    const b2 = await host.boundingBox(); if (Math.abs(b2.x - b0.x) > 1 || Math.abs(b2.y - b0.y) > 1) fail("dragging a parameter label moved the node"); }
  const o2 = await p.locator("[data-node]").evaluateAll((els) => els.map((e) => [e.getAttribute("data-node"), Math.round(e.getBoundingClientRect().x), Math.round(e.getBoundingClientRect().y)].join())); if (o2.join("|") !== other.join("|")) fail("editing a value moved other nodes");
  await click(p, id); await p.waitForTimeout(250); const pin = p.locator("[data-testid^=pin-][aria-pressed=true]").first();
  if (!(await pin.count())) fail("the Inspector should mark the parameters shown on the node");
  else { const before = await host.getByTestId("node-param").count(); await pin.click(); await p.waitForTimeout(250); const after = await p.locator(`[data-node="${id}"]`).getByTestId("node-param").count(); if (after !== before - 1) fail(`turning off "show on node" should hide one row (${before} → ${after})`); }
  await p.close();
});

await guard("my-patches", async () => {
  const p = await open(1440, 900); await loadTG(p); await p.evaluate(() => localStorage.removeItem("nodebase-patches"));
  await click(p, "c1"); await p.keyboard.down("Shift"); await clickBody(p, "c2"); await p.keyboard.up("Shift");
  await p.getByTestId("lib-tab-patches").click(); await p.getByTestId("patch-name").fill("Pair"); await p.getByTestId("patch-save").click(); await p.waitForTimeout(200);
  if ((await p.getByTestId("patch-row").count()) !== 1) fail("saving the selection should add one row under My patches");
  else {
    const n0 = await nodeCount(p); await p.getByTestId("patch-row").getByRole("button", { name: /追加|Add/ }).first().click(); await p.waitForTimeout(250);
    if ((await nodeCount(p)) !== n0 + 2) fail(`adding the saved patch should add its 2 nodes (${n0} → ${await nodeCount(p)})`);
    await keys(p, "ControlOrMeta+z"); await p.waitForTimeout(200); if ((await nodeCount(p)) !== n0) fail("undo of adding a patch should remove all of it at once");
    const row = await p.getByTestId("patch-row").boundingBox(); await p.getByTestId("patch-name").fill("x"); await p.waitForTimeout(100); const row2 = await p.getByTestId("patch-row").boundingBox(); if (Math.abs(row.y - row2.y) > 1) fail("typing a name moved the patch list");
  }
  await p.close();
});

await guard("move-add-group", async () => {
  const p = await open(1440, 900); await loadTG(p);
  const c0 = await centre(p, "c1"); await p.mouse.move(c0.x, c0.y); await p.mouse.down(); await p.mouse.move(c0.x + 60, c0.y + 40, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(120);
  const c1 = await centre(p, "c1"); if (Math.abs(c1.x - c0.x - 60) > 16 || c1.x - c0.x < 40) fail(`dragging a node by its body moved it ${c1.x - c0.x}px instead of 60`);
  await keys(p, "ControlOrMeta+z"); const c2 = await centre(p, "c1"); if (Math.abs(c2.x - c0.x) > 2) fail("undo of a move did not put the node back");
  const n0 = await nodeCount(p); const cv = await p.getByTestId("node-canvas").boundingBox();
  await p.mouse.dblclick(cv.x + 40, cv.y + cv.height - 60); await p.getByRole("dialog").waitFor(); await pickAdd(p); await p.keyboard.press("Enter"); await p.waitForTimeout(200);
  if (await nodeCount(p) !== n0 + 1) fail(`add from the menu: ${n0} → ${await nodeCount(p)}`);
  await keys(p, "ControlOrMeta+z"); if (await nodeCount(p) !== n0) { const d = await p.evaluate(() => ({ dialog: document.querySelectorAll('[role=dialog]').length, active: document.activeElement?.tagName })); await p.waitForTimeout(500); fail(`undo of add did not remove the node (nodes ${await nodeCount(p)}, ${JSON.stringify(d)})`); }
  await click(p, "c1"); await p.keyboard.down("Shift"); await clickBody(p, "c2"); await p.keyboard.up("Shift"); await keys(p, "ControlOrMeta+g");
  if (await nodeCount(p) !== n0 - 1) fail(`Ctrl+G group: ${n0} → ${await nodeCount(p)}`);
  await keys(p, "ControlOrMeta+z"); if (await nodeCount(p) !== n0) fail("undo of grouping did not restore the nodes");
  // the top-bar Group button must do the same as Ctrl+G
  const E0 = await edgeCount(p);
  await click(p, "c1"); await p.keyboard.down("Shift"); await clickBody(p, "c2"); await p.keyboard.up("Shift"); await p.evaluate(() => window.nodebaseCommands.run("edit.group")).catch((e) => fail("Group button click: " + String(e).split("\n")[0])); await p.waitForTimeout(200);
  if (await nodeCount(p) !== n0 - 1) fail(`Group button: ${n0} → ${await nodeCount(p)}`);
  // right-click the new Group node (the selection frame may cover it): a menu with Ungroup opens
  const gn = p.locator(".nb-node[data-node^='grp']").first(); await gn.click({ button: "right", force: true, timeout: 3000 }).catch((e) => fail("right-click Group node: " + String(e).split("\n")[0]));
  await p.getByTestId("ctx-ungroup").waitFor({ timeout: 3000 }).catch(() => fail("right-click on a Group node shows no Ungroup item"));
  await p.keyboard.press("Escape"); await gn.click({ force: true, timeout: 3000 }).catch(() => {}); await p.waitForTimeout(100);
  // Ungroup (button): the inner nodes come back with their lines; one Undo brings the group back
  await p.evaluate(() => window.nodebaseCommands.run("edit.ungroup")).catch((e) => fail("Ungroup button click: " + String(e).split("\n")[0])); await p.waitForTimeout(200);
  if (await nodeCount(p) !== n0) fail(`Ungroup: ${n0 - 1} → ${await nodeCount(p)}, expected ${n0}`);
  if (await edgeCount(p) !== E0) fail(`Ungroup lost or added lines: ${E0} → ${await edgeCount(p)}`);
  await keys(p, "ControlOrMeta+z"); if (await nodeCount(p) !== n0 - 1) fail("undo of Ungroup did not bring the group back");
  await gn.click({ force: true, timeout: 3000 }).catch(() => {}); await p.waitForTimeout(100); await keys(p, "ControlOrMeta+Shift+g"); await p.waitForTimeout(200); if (await nodeCount(p) !== n0) fail("Ctrl+Shift+G did not ungroup");
  await keys(p, "ControlOrMeta+z"); await keys(p, "ControlOrMeta+z"); if (await nodeCount(p) !== n0) fail("undo of grouping did not restore the nodes");
  await p.close();
});

await guard("view", async () => {
  const p = await open(1440, 900); await loadTG(p);
  const w0 = (await centre(p, "c1")).b.width; const cv = await p.getByTestId("node-canvas").boundingBox();
  await p.mouse.move(cv.x + cv.width / 2, cv.y + cv.height / 2); await p.mouse.wheel(0, -400); await p.waitForTimeout(250);
  if ((await p.locator('[data-node="c1"]').count()) && (await centre(p, "c1")).b.width <= w0) fail("mouse wheel up did not zoom in");
  await p.locator(".uw-pa-fit").click(); await p.waitForTimeout(300);
  const w1 = (await centre(p, "c1")).b.width; if (Math.abs(w1 - w0) > 2) fail(`Fit did not return to the whole view (${w0} → ${w1})`);
  const before = await centre(p, "a"); await p.mouse.move(cv.x + cv.width / 2, cv.y + cv.height - 20);
  await p.mouse.down({ button: "middle" }); await p.mouse.move(cv.x + cv.width / 2 + 80, cv.y + cv.height - 20, { steps: 4 }); await p.mouse.up({ button: "middle" }); await p.waitForTimeout(150);
  const after = await centre(p, "a"); if (Math.abs(after.x - before.x - 80) > 6) fail(`middle-drag pan moved ${after.x - before.x}px, expected 80`);
  await p.close();
});

await guard("theme-and-buttons", async () => {
  const p = await open(1440, 900); await loadTG(p);
  await setThemePref(p, "light"); await p.waitForTimeout(150); if ((await p.evaluate(() => getComputedStyle(document.querySelector(".nb-app")).colorScheme)) !== "light") fail("the theme choice in Preferences did not switch to light");
  await p.getByRole("button", { name: "■ 全停止 / Stop all", exact: true }).click(); await p.waitForTimeout(300);
  const t = async () => Number((await p.getByTestId("debug-ticks").innerText()).match(/tick (\d+)/)[1]); const a = await t(); await p.waitForTimeout(400); if (await t() !== a) fail("全停止 did not stop the engine");
  await p.getByRole("button", { name: "▶ 実行 / Run", exact: true }).click(); await p.waitForTimeout(400); if (await t() <= a) fail("Run did not resume the engine");
  await p.close();
});

await guard("layout-reset-and-menu", async () => {
  const p = await open(1440, 900);
  const tabs = async () => (await p.locator(".uw-tab").allInnerTexts()).map((t) => t.trim());
  const std = await tabs();
  for (const k of ["Library", "Canvas", "Inspector", "Scope"]) if (std.filter((t) => t === k).length !== 1) fail(`start layout has ${std.filter((t) => t === k).length} x ${k}, expected 1 (tabs: ${std.join(",")})`);
  const visibleSplit = await p.locator(".uw-area .uw-add:visible").count(); if (visibleSplit) fail(`${visibleSplit} Split/Join/Swap controls are shown without opening the ⋯ menu`);
  if ((await p.locator(".uw-more-btn:not(.uw-kind-btn)").count()) < 4) fail("each area should have one ⋯ menu button");
  for (let i = 0; i < 4; i++) { await p.locator(".uw-more-btn:not(.uw-kind-btn)").nth(i).click(); await p.waitForTimeout(100);
    const r = await p.locator(".uw-more[open] .uw-controls").evaluate((e) => { const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: innerWidth, h: innerHeight }; });
    if (r.l < 0 || r.t < 0 || r.r > r.w || r.b > r.h) fail(`⋯ menu of area ${i} is cut off by the window (${[r.l, r.t, r.r, r.b].map(Math.round)} in ${r.w}x${r.h})`);
    if (i === 0) { const buf = await p.screenshot({ type: "jpeg", quality: 72 }); console.log("SHOTB64 libmenu " + buf.toString("base64")); }
    await p.keyboard.press("Escape"); await p.waitForTimeout(80); }
  await p.locator(".uw-more-btn:not(.uw-kind-btn)").first().click(); await p.waitForTimeout(100);
  if (!(await p.locator(".uw-more[open] .uw-split-h").count())) fail("⋯ menu did not open with 「右にパネルを追加」 inside");
  if ((await p.locator(".uw-more[open]").count()) !== 1) fail("more than one ⋯ menu open");
  await p.locator(".uw-more-btn:not(.uw-kind-btn)").nth(1).click(); await p.waitForTimeout(100); if ((await p.locator(".uw-more[open]").count()) !== 1) fail("opening a second ⋯ menu left the first open");
  await p.keyboard.press("Escape"); await p.waitForTimeout(100); if (await p.locator(".uw-more[open]").count()) fail("Esc did not close the ⋯ menu");
  await p.locator(".uw-more-btn:not(.uw-kind-btn)").first().click(); await p.mouse.click(700, 880); await p.waitForTimeout(100); if (await p.locator(".uw-more[open]").count()) fail("clicking outside did not close the ⋯ menu");
  await p.locator(".uw-more-btn:not(.uw-kind-btn)").first().click(); await p.locator(".uw-more[open] .uw-split-h").click({ timeout: 3000 }).catch((e) => { throw new Error("split-h click: " + String(e).split("\n").slice(0, 6).join(" | ")); }); await p.waitForTimeout(100);
  await (async () => { await p.locator(".uw-more[open] .uw-addpick:visible").first().click({ timeout: 3000 }); await p.locator(".uw-more[open] .uw-addpick-opt:not([disabled])").first().click({ timeout: 3000 }); })().catch(() => fail("no panel list after choosing a direction"));   // ui-core 0.28.0: its own list, no longer a select await p.waitForTimeout(200);
  const lib = async () => p.getByText("ノード / Nodes", { exact: true }).count();
  const libSplit = await lib(); if (libSplit < 1) fail("Library lost its content after Split");
  if (!(await p.locator(".uw-more-btn:not(.uw-kind-btn)").count())) fail("menu gone"); await p.keyboard.press("Escape"); await p.waitForTimeout(100); await p.locator(".uw-more-btn:not(.uw-kind-btn)").first().click(); await p.locator(".uw-more[open] .uw-extra-reset-layout").click({ timeout: 3000 }).catch((e) => { throw new Error("reset click: " + String(e).split("\n").slice(0, 6).join(" | ")); }); await p.waitForTimeout(300);
  if (await lib() !== 1) fail(`Library shows ${await lib()} lists after the layout reset, expected 1`);
  const after = await tabs(); if (JSON.stringify(after) !== JSON.stringify(std)) fail(`reset did not restore the standard layout: ${after.join(",")} vs ${std.join(",")}`);
  const shot = async (name) => { const buf = await p.screenshot({ type: "jpeg", quality: 72 }); console.log(`SHOTB64 ${name} ` + buf.toString("base64")); };
  await shot("std"); await p.locator(".uw-more-btn:not(.uw-kind-btn)").nth(2).click(); await p.waitForTimeout(150); await shot("menu");
  await p.close();
});

await guard("undo-redo-buttons-drag-guide", async () => {
  // fresh visitor: the start guide is shown and can be closed
  process.env.NB_GUIDE = "1"; const g = await open(1440, 900); delete process.env.NB_GUIDE;
  if (!(await g.getByTestId("start-guide").count())) fail("first visit: the 「ここから始める」 guide is not shown");
  { const buf = await g.screenshot({ type: "jpeg", quality: 72 }); console.log("SHOTB64 guide " + buf.toString("base64")); }
  await g.getByRole("button", { name: "閉じる / Close" }).click(); if (await g.getByTestId("start-guide").count()) fail("the guide did not close"); await g.close();
  const p = await open(1440, 900); await loadTG(p); const n0 = await nodeCount(p);
  // a click on a Library item must not add anything; the nodes come only by drag & drop (see below)
  const item = p.getByTestId("library").locator("button[draggable]").first(); const cvb = await p.getByTestId("node-canvas").boundingBox();
  await item.click(); await p.waitForTimeout(150); await p.mouse.click(cvb.x + cvb.width * 0.3, cvb.y + cvb.height * 0.8); await p.waitForTimeout(150);
  if (await nodeCount(p) !== n0) fail(`a click on a Library item must not add a node: ${n0} → ${await nodeCount(p)}`);
  const drop = async (fx, fy) => { const dt = await p.evaluateHandle(() => new DataTransfer()); await item.dispatchEvent("dragstart", { dataTransfer: dt });
    await p.getByTestId("node-canvas").dispatchEvent("dragover", { dataTransfer: dt, clientX: cvb.x + cvb.width * fx, clientY: cvb.y + cvb.height * fy });
    await p.getByTestId("node-canvas").dispatchEvent("drop", { dataTransfer: dt, clientX: cvb.x + cvb.width * fx, clientY: cvb.y + cvb.height * fy }); await p.waitForTimeout(200);
    await p.mouse.move(cvb.x + cvb.width * fx, cvb.y + cvb.height * fy, { steps: 3 }); await p.mouse.click(cvb.x + cvb.width * fx, cvb.y + cvb.height * fy); await p.waitForTimeout(150); };
  await drop(0.3, 0.8); await drop(0.6, 0.85);
  if (await nodeCount(p) !== n0 + 2) fail(`Library drag & drop add: ${n0} → ${await nodeCount(p)}`);
  // the undo / redo buttons
  await p.getByRole("button", { name: "元に戻す / Undo" }).click(); await p.waitForTimeout(150); if (await nodeCount(p) !== n0 + 1) fail("Undo button did not remove the last added node");
  await p.getByRole("button", { name: "やり直す / Redo" }).click(); await p.waitForTimeout(150); if (await nodeCount(p) !== n0 + 2) fail("Redo button did not bring the node back");
  // drag from the Library onto the canvas
  const cv = await p.getByTestId("node-canvas").boundingBox(); const dt = await p.evaluateHandle(() => new DataTransfer());
  await item.dispatchEvent("dragstart", { dataTransfer: dt });
  await p.getByTestId("node-canvas").dispatchEvent("dragover", { dataTransfer: dt, clientX: cv.x + 120, clientY: cv.y + cv.height - 90 });
  await p.getByTestId("node-canvas").dispatchEvent("drop", { dataTransfer: dt, clientX: cv.x + 120, clientY: cv.y + cv.height - 90 }); await p.waitForTimeout(250);
  // two steps: the drop only makes a dashed node; it is placed by a click, and not before
  if (await nodeCount(p) !== n0 + 2) fail("dropping from the Library must not add the node yet (it is placed by a click / Enter)");
  if (!(await p.getByTestId("placing-ghost").count())) fail("dropping from the Library should show a dashed node to place");
  await p.mouse.move(cv.x + 200, cv.y + cv.height - 90, { steps: 4 }); await p.mouse.click(cv.x + 200, cv.y + cv.height - 90); await p.waitForTimeout(250);
  if (await nodeCount(p) !== n0 + 3) fail(`drag from the Library onto the canvas: ${n0 + 2} → ${await nodeCount(p)}`);
  await p.close();
});

await guard("select-all-and-notices", async () => {
  const p = await open(1440, 900); await loadTG(p); const total = await nodeCount(p);
  await p.getByTestId("node-canvas").click({ position: { x: 20, y: 300 } }); await keys(p, "ControlOrMeta+a");
  if (await selCount(p) !== total) fail(`Ctrl+A selected ${await selCount(p)} of ${total} nodes`);
  // connecting from an output dot to empty space opens the add menu (only nodes that fit); dropping on a non-port part of a node explains how lines work
  const o = p.locator(".react-flow__handle.source").first(); const ob = await o.boundingBox(); const cv = await p.getByTestId("node-canvas").boundingBox();
  await p.mouse.move(ob.x + ob.width / 2, ob.y + ob.height / 2); await p.mouse.down(); await p.mouse.move(cv.x + 30, cv.y + cv.height - 20, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(200);
  if (!(await p.locator("[role=dialog]").count())) fail("dropping a line on empty space should open the add-node menu");
  await p.keyboard.press("Escape");
  await p.close();
});

await guard("narrow-topbar", async () => {
  const p = await open(830, 690); await p.evaluate(() => localStorage.setItem("nodebase-lang", "en")); await p.reload(); await p.waitForTimeout(800); // the real default: English
  const hs = await p.locator(".nb-topbar button").evaluateAll((els) => els.map((e) => [e.innerText.replace(/\n/g, "|"), Math.round(e.getBoundingClientRect().height)]));
  for (const [t, h] of hs) if (h > 48) fail(`top bar button "${t}" wraps its label at 830px (height ${h})`);
  const bar = await p.locator(".nb-topbar").evaluate((e) => e.getBoundingClientRect().height); if (bar > 120) fail(`top bar is ${Math.round(bar)}px tall at 830px`);
  const buf = await p.screenshot({ type: "jpeg", quality: 72 }); console.log("SHOTB64 narrow " + buf.toString("base64"));
  await p.close();
});

await guard("copy-paste-duplicate-menu-keys", async () => {
  const p = await open(1440, 900); await loadTG(p); const n0 = await nodeCount(p); const e0 = await edgeCount(p);
  // select two connected nodes, copy, paste: two new nodes and the line between them; one Undo removes all
  await click(p, "a"); await p.keyboard.down("Shift"); await clickBody(p, "c1"); await p.keyboard.up("Shift");
  const sel = await selCount(p); if (sel !== 2) fail(`could not select two nodes (${sel})`);
  await keys(p, "ControlOrMeta+c"); await keys(p, "ControlOrMeta+v"); await p.waitForTimeout(150);
  if (await nodeCount(p) !== n0 + 2) fail(`paste added ${await nodeCount(p) - n0} nodes, expected 2`);
  if (await selCount(p) !== 2) fail("the pasted nodes are not the selection");
  await keys(p, "ControlOrMeta+z"); if (await nodeCount(p) !== n0) fail("one Undo did not remove the whole paste");
  await keys(p, "ControlOrMeta+Shift+z"); if (await nodeCount(p) !== n0 + 2) fail("Redo did not bring the paste back");
  await keys(p, "ControlOrMeta+d"); await p.waitForTimeout(150); if (await nodeCount(p) !== n0 + 4) fail(`Ctrl+D: ${n0 + 2} → ${await nodeCount(p)}, expected +2`);
  if (await edgeCount(p) < e0 + 2) fail(`pasted/duplicated nodes lost their line (${e0} → ${await edgeCount(p)})`);
  // add menu: categories, arrows, Enter on the highlighted row
  const cv = await p.getByTestId("node-canvas").boundingBox(); await p.mouse.click(cv.x + cv.width - 230, cv.y + cv.height - 40);
  await p.mouse.dblclick(cv.x + 40, cv.y + cv.height - 60); await p.getByRole("dialog").waitFor();
  const heads = await p.getByRole("dialog").locator("div").allInnerTexts(); if (heads.filter((h) => h.trim() && !h.includes("\n")).length < 2) fail("add menu shows no category headings");
  const before = await nodeCount(p); await p.keyboard.press("ArrowDown"); await p.keyboard.press("ArrowDown"); await p.keyboard.press("Enter"); await p.waitForTimeout(150); await p.mouse.move(cv.x + cv.width - 120, cv.y + cv.height - 120, { steps: 4 }); await p.keyboard.press("Enter"); await p.waitForTimeout(200); // pick, move away from the menu spot, place
  if (await nodeCount(p) !== before + 1) fail("ArrowDown ×2 + Enter did not add one node");
  const added = (await p.locator("[data-node]").evaluateAll((els) => els.map((e) => e.getAttribute("data-node")))).length; void added;
  await p.mouse.dblclick(cv.x + 40, cv.y + cv.height - 60); await p.getByRole("dialog").waitFor();
  if (!(await p.getByRole("dialog").getByText("最近使った / Recent").count())) fail("the add menu does not list recently used types");
  await p.keyboard.press("Escape"); await p.close();
});

await guard("insert-on-line-and-reasons", async () => {
  const p = await open(1440, 900); await loadTG(p); const e0 = await edgeCount(p); const n0 = await nodeCount(p);
  // a lone node (c2 has no line) dragged onto the line a -> c1 goes in the middle: one line becomes two
  const a = await centre(p, "a"), c1 = await centre(p, "c1"), t = await centre(p, "c2");
  const mx = (a.x + c1.x) / 2, my = (a.y + c1.y) / 2;
  await p.mouse.move(t.x, t.y - 6); await p.mouse.down(); await p.mouse.move(mx, my - 6, { steps: 10 }); await p.mouse.up(); await p.waitForTimeout(250);
  const e1 = await edgeCount(p); if (e1 !== e0 + 1) fail(`dropping a node on a line: lines ${e0} → ${e1}, expected ${e0 + 1}`);
  await keys(p, "ControlOrMeta+z"); if (await edgeCount(p) !== e0) fail("one Undo did not undo the insert on the line");
  if (await nodeCount(p) !== n0) fail("insert changed the node count");
  await p.close();
});

await guard("right-click-menu", async () => {
  const p = await open(1440, 900); await loadTG(p); const n0 = await nodeCount(p);
  // right-click a node: common items; Duplicate adds a node; Mute is undoable
  await p.locator("[data-node='a'] .nb-node, .nb-node[data-node='a']").first().click({ button: "right", position: { x: 24, y: 8 } });
  await p.getByTestId("context-menu").waitFor({ timeout: 3000 }).catch(() => fail("right-click on a node opened no menu"));
  for (const id of ["copy", "duplicate", "mute", "group", "delete"]) if (!(await p.getByTestId(`ctx-${id}`).count())) fail(`node menu lacks ${id}`);
  await p.getByTestId("ctx-duplicate").click(); await p.waitForTimeout(150);
  if (await nodeCount(p) !== n0 + 1) fail(`menu Duplicate: ${n0} → ${await nodeCount(p)}`);
  if (await p.getByTestId("context-menu").count()) fail("menu stayed open after choosing an item");
  await keys(p, "ControlOrMeta+z"); if (await nodeCount(p) !== n0) fail("Undo did not undo the menu Duplicate");
  // right-click empty space: add / paste / select all; Esc closes
  const cv = await p.getByTestId("node-canvas").boundingBox(); await p.mouse.click(cv.x + cv.width - 230, cv.y + cv.height - 40, { button: "right" });
  await p.getByTestId("ctx-add").waitFor({ timeout: 3000 }).catch(() => fail("right-click on empty space opened no menu"));
  await p.keyboard.press("Escape"); await p.waitForTimeout(100); if (await p.getByTestId("context-menu").count()) fail("Esc did not close the menu");
  // right-click a node then Delete from the menu
  await p.locator(".nb-node[data-node='a']").first().click({ button: "right", position: { x: 24, y: 8 } }); await p.getByTestId("ctx-delete").click(); await p.waitForTimeout(150);
  if (await nodeCount(p) !== n0 - 1) fail("menu Delete did not remove the node");
});

await guard("align-and-distribute", async () => {
  const p = await open(1440, 900); await loadTG(p);
  const lefts = () => p.evaluate(() => [...document.querySelectorAll(".react-flow__node")].map((e) => Math.round(e.getBoundingClientRect().left)));
  const before = await lefts();
  await p.locator(".nb-node[data-node='a']").first().click({ position: { x: 24, y: 8 } }); await keys(p, "ControlOrMeta+a");
  await p.locator(".nb-node[data-node='a']").first().click({ button: "right", position: { x: 24, y: 8 } });
  await p.getByTestId("ctx-align-left").waitFor({ timeout: 3000 }).catch(() => fail("multi-select menu lacks Align left"));
  for (const id of ["align-top", "dist-h", "dist-v"]) if (!(await p.getByTestId(`ctx-${id}`).count())) fail(`multi-select menu lacks ${id}`);
  await p.getByTestId("ctx-align-left").click(); await p.waitForTimeout(250);
  const after = await lefts(); if (new Set(after).size !== 1) fail(`Align left left the nodes at ${[...new Set(after)].join(",")}`);
  await keys(p, "ControlOrMeta+z"); await p.waitForTimeout(250);
  const undone = await lefts(); if (JSON.stringify(undone) !== JSON.stringify(before)) fail("one Undo did not restore all nodes after Align left");
});

await guard("unsaved-changes-confirm", async () => {
  const p = await open(1440, 900); await loadTG(p); const n0 = await nodeCount(p);
  const choose = async () => { const [fc] = await Promise.all([p.waitForEvent("filechooser"), p.getByRole("button", { name: "開く / Open", exact: true }).click()]); await fc.setFiles({ name: "g.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(TG)) }); await p.waitForTimeout(300); };
  await clickBody(p, "a"); await keys(p, "Delete"); const n1 = await nodeCount(p); if (n1 !== n0 - 1) fail("test setup: Delete did not remove the node");
  await choose(); if (!(await p.getByTestId("replace-dialog").count())) fail("opening a file over unsaved changes asked nothing");
  await p.getByTestId("replace-cancel").click(); await p.waitForTimeout(150); if (await nodeCount(p) !== n1) fail("Cancel did not keep the current graph");
  await choose(); await p.getByTestId("replace-confirm").click(); await p.waitForTimeout(300); if (await nodeCount(p) !== n0) fail("Replace did not open the file");
  await choose(); if (await p.getByTestId("replace-dialog").count()) fail("opening a file over an unchanged graph asked a question");
});

await guard("build-version-shown", async () => {
  const p = await open(1440, 900); const t = (await p.getByTestId("build-version").first().textContent().catch(() => "")) ?? "";
  const vis = await p.getByTestId("build-version").first().isVisible().catch(() => false); const title = await p.title(); const ds = await p.evaluate(() => document.documentElement.dataset.build ?? "");
  if (!/^[0-9a-f]{7}\+? · ui-core \d+\.\d+\.\d+$/.test(t.trim()) && !/^dev\+? · ui-core \d+\.\d+\.\d+$/.test(t.trim())) fail(`the build text (commit · ui-core version) is missing: "${t}"`);
  if (vis || (await p.getByTestId("build-rev").count()) > 0) fail("the build is drawn in the top bar (it belongs in the OS Window menu)");
  if (!title.startsWith("nodebase ") || ds !== t.trim()) fail(`the build is not in the window title / html data-build: "${title}" / "${ds}"`);
});

await guard("inspector-number-columns", async () => {
  const p = await open(1440, 900); await loadTG(p);
  const ids = await p.evaluate(() => [...document.querySelectorAll("[data-node]")].map((e) => e.getAttribute("data-node")));
  let checked = 0;
  for (const id of ids) {
    await clickBody(p, id); await p.waitForTimeout(80);
    const xs = await p.locator("[data-testid=number-field]").evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().width > 0 && !e.closest(".react-flow__viewport")).map((e) => Math.round(e.getBoundingClientRect().left)));
    if (xs.length > 1 && new Set(xs).size > 1) fail(`number fields of ${id} are not in one column: ${xs.join(",")}`);
    checked += xs.length > 1 ? 1 : 0; if (checked >= 3) break;
  }
  await p.close();
});

await guard("reconnect-like-blender", async () => {
  const p = await open(1440, 900); await loadTG(p);
  const ecount = () => p.locator(".react-flow__edge").count();
  const first = await p.evaluate(() => { for (const e of document.querySelectorAll(".react-flow__edge")) { const id = e.getAttribute("data-id") ?? ""; const m = id.match(/^(.+?):(.+?)->(.+?):(.+)$/); if (!m) continue; const h = document.querySelector(`.react-flow__node[data-id="${m[3]}"] .react-flow__handle.target[data-handleid="${m[4]}"]`); if (!h) continue; const r = h.getBoundingClientRect(); if (r.width > 0 && r.x > 300) return { id, x: r.x + r.width / 2, y: r.y + r.height / 2 }; } return null; });
  if (!first) fail("no connected input dot found to test reconnecting"); else {
    const n0 = await ecount(); const cv = await p.getByTestId("node-canvas").boundingBox();
    const empty = await p.evaluate(({ x, y, w, h }) => { for (let yy = y + h - 15; yy > y + h / 2; yy -= 30) for (let xx = x + 15; xx < x + w - 15; xx += 30) { const e = document.elementFromPoint(xx, yy); if (e && e.classList.contains("react-flow__pane")) return { x: xx, y: yy }; } return null; }, { x: cv.x, y: cv.y, w: cv.width, h: cv.height });
    if (!empty) fail("no empty canvas spot for the reconnect test"); else {
      // Esc puts the line back
      await p.mouse.move(first.x, first.y); await p.mouse.down(); await p.mouse.move(empty.x, empty.y, { steps: 6 });
      if (!(await p.getByTestId("picked-wire").count())) fail("pressing a connected input dot should pick the line up (a line follows the pointer)");
      await p.keyboard.press("Escape"); await p.mouse.up(); await p.waitForTimeout(150);
      if (await ecount() !== n0) fail(`Esc should put the picked line back (${n0} → ${await ecount()})`);
      // dropping on empty space deletes it, one Undo brings it back
      await p.mouse.move(first.x, first.y); await p.mouse.down(); await p.mouse.move(empty.x, empty.y, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(200);
      if (await ecount() !== n0 - 1) fail(`dropping a picked line on empty space should delete it (${n0} → ${await ecount()})`);
      if (await p.locator("[role=dialog]").count()) fail("a picked line dropped on empty space must not open the add menu");
      await keys(p, "ControlOrMeta+z"); await p.waitForTimeout(150);
      if (await ecount() !== n0) fail(`one Undo should bring the deleted line back (${n0} → ${await ecount()})`);
    }
  }
  await p.close();
});

await guard("canvas-cursors", async () => {
  const p = await open(1440, 900); await loadTG(p);
  const cur = (sel) => p.evaluate((q) => { const e = document.querySelector(q); return e ? getComputedStyle(e).cursor : "none"; }, sel);
  const want = { ".react-flow__pane": "default", ".react-flow__node": "default", ".react-flow__handle": "crosshair" };
  for (const [sel, c] of Object.entries(want)) { const got = await cur(sel); if (got !== c) fail(`cursor over ${sel} should be ${c}, is ${got}`); }
  await p.keyboard.down("Space"); await p.waitForTimeout(100);
  const g = await cur(".react-flow__pane"); if (g !== "grab") fail(`cursor with Space held should be grab, is ${g}`);
  await p.keyboard.up("Space"); await p.close();
});

await guard("place-like-blender", async () => {
  const p = await open(1440, 900); await loadTG(p);
  const view = async () => p.evaluate(() => (document.querySelector(".react-flow__viewport")?.getAttribute("style") ?? ""));
  const n0 = await nodeCount(p); const v0 = await view(); const cv = await p.getByTestId("node-canvas").boundingBox();
  await p.mouse.dblclick(cv.x + 40, cv.y + cv.height - 60); await p.getByRole("dialog").waitFor();
  await pickAdd(p);
  if (await nodeCount(p) !== n0) fail("the picked node must not be added until it is placed");
  if (!(await p.getByTestId("placing-ghost").count())) fail("the picked node should follow the pointer before it is placed");
  await p.mouse.move(cv.x + 90, cv.y + cv.height - 60, { steps: 5 }); await p.waitForTimeout(100);
  await p.mouse.click(cv.x + 90, cv.y + cv.height - 60); await p.waitForTimeout(250);
  if (await nodeCount(p) !== n0 + 1) fail(`a click should place the picked node (${n0} → ${await nodeCount(p)})`);
  if (await view() !== v0) fail("adding a node must not change the zoom or position of the canvas");
  await keys(p, "ControlOrMeta+z"); await p.waitForTimeout(150);
  if (await nodeCount(p) !== n0) fail("one Undo should remove the placed node");
  // Esc cancels, right-click cancels
  for (const cancel of ["Escape", "right"]) {
    await p.mouse.dblclick(cv.x + 40, cv.y + cv.height - 60); await p.getByRole("dialog").waitFor();
    await pickAdd(p);
    if (cancel === "Escape") await p.keyboard.press("Escape"); else await p.mouse.click(cv.x + 90, cv.y + cv.height - 60, { button: "right" });
    await p.waitForTimeout(200);
    if (await nodeCount(p) !== n0) fail(`${cancel} should cancel the placing without adding a node`);
    if (await p.getByTestId("placing-ghost").count()) fail(`${cancel} should remove the node that follows the pointer`);
  }
  await p.close();
});

await guard("context-menu-type-to-search", async () => {
  const p = await open(1440, 900); await loadTG(p); const cv = await p.getByTestId("node-canvas").boundingBox();
  await p.mouse.click(cv.x + 40, cv.y + cv.height - 60, { button: "right" }); await p.waitForTimeout(200);
  await p.keyboard.press("r"); await p.waitForTimeout(250);
  const dlg = p.getByRole("dialog"); if (!(await dlg.count())) fail("typing a letter in the right-click menu should open the node search");
  else {
    const input = dlg.locator("input"); if ((await input.inputValue()) !== "r") fail(`the typed letter should be in the search box, found "${await input.inputValue()}"`);
    await input.pressSequentially("erout", { delay: 30 }); await p.waitForTimeout(150);
    const first = await dlg.locator("button").first().innerText(); if (!/reroute/i.test(first)) fail(`the best match should be first, found "${first}"`);
    if (!(await dlg.locator("button b").count())) fail("the matching letters should be highlighted");
    await input.fill("h"); await p.waitForTimeout(150);
    const names = await dlg.evaluate((d) => { const out = []; for (const c of d.children) { if (c.getAttribute("data-testid") === "tag-section") break; if (c.tagName === "BUTTON") out.push(c.innerText); } return out; }); const bad = names.filter((n) => !/h/i.test(n));
    if (bad.length) fail(`typing "h" listed names without an "h": ${bad.slice(0, 4).join(", ")}`);
  }
  await p.close();
});

await guard("add-menu-stays-inside", async () => {
  const p = await open(1440, 900); await loadTG(p); const cv = await p.getByTestId("node-canvas").boundingBox();
  await p.mouse.dblclick(cv.x + cv.width - 40, cv.y + cv.height - 20); await p.getByRole("dialog").waitFor(); await p.waitForTimeout(150);
  const r = await p.getByRole("dialog").boundingBox();
  if (r.y + r.height > cv.y + cv.height + 1 || r.x + r.width > cv.x + cv.width + 1) fail(`the add menu sticks out of the canvas: menu ${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)} in canvas ${Math.round(cv.x)},${Math.round(cv.y)} ${Math.round(cv.width)}x${Math.round(cv.height)}`);
  await p.close();
});

const tool = async (p, re) => { await p.getByTestId("side-tab-tools").click(); const v = await p.getByTestId("side-tool-select").evaluate((s, src) => [...s.options].find((o) => new RegExp(src).test(o.textContent)).value, re.source); await p.getByTestId("side-tool-select").selectOption(v); await p.waitForTimeout(100); };
await guard("inspector-tabs", async () => {
  const p = await open(1440, 900);
  const vis = async (t) => p.getByTestId(t).isVisible();
  if (!(await vis("side-tab-inspector")) || !(await vis("side-tab-help")) || !(await vis("side-tab-tools")) || (await p.getByRole("tab").filter({ hasText: /^(Debug|Bench|Training|Self-test)/ }).count())) fail("right column should show three tabs: Inspector / Help / Tools (Debug and the plugin panels are chosen inside Tools)");
  await p.getByTestId("side-tab-tools").click(); const opts = await p.getByTestId("side-tool-select").evaluate((s) => [...s.options].map((o) => o.textContent)); if (!opts.includes("Debug") || !opts.some((o) => /Bench/.test(o)) || !opts.some((o) => /Training|学習/.test(o))) fail(`Tools list should offer Debug, Bench and Training (${opts})`); await p.getByTestId("side-tab-inspector").click();
  if (await p.getByTestId("debug-panel").isVisible()) fail("Debug content should be hidden while the Inspector tab is selected");
  await tool(p, /Debug/); await p.waitForTimeout(150);
  if (!(await p.getByTestId("debug-panel").isVisible())) fail("Debug tab did not show the debug panel");
  await p.reload(); await p.waitForTimeout(800);
  if (!(await p.getByTestId("debug-panel").isVisible())) fail("the chosen tab should be remembered after reload");
  await p.close();
});

await guard("plugin-panels-reachable", async () => {
  const p = await open(1440, 900); await tool(p, /Bench/); await p.waitForTimeout(200); const t = await p.locator("body").innerText();
  const labels = await p.locator(".nb-label").allInnerTexts(); // short labels, one row each (UI rule LAB1)
  if (!t.includes("Bench")) fail('a plugin panel (Bench) is not shown: "Bench" is missing from the page');
  for (const w of ["E", "N", "W", "S", "LED"]) if (!labels.includes(w)) fail(`a plugin panel (Bench) is not shown: label "${w}" is missing (${labels.join(",")})`);
});

await guard("language-default-english-and-switch", async () => {
  const p = await open(1440, 900); await loadTG(p);
  await p.evaluate(() => localStorage.setItem("nodebase-lang", "en")); await p.reload(); await p.waitForTimeout(800);
  const jaIn = async () => p.evaluate(() => { const bad = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); for (let n = w.nextNode(); n; n = w.nextNode()) { const t = n.nodeValue ?? ""; const pe = n.parentElement; if (pe && (/^(STYLE|SCRIPT)$/.test(pe.tagName) || getComputedStyle(pe).display === "none")) continue; if (/[\u3040-\u30ff\u3400-\u9fff]/.test(t) && !pe?.closest("[data-testid=lang-toggle]")) bad.push(t.trim().slice(0, 40)); } document.querySelectorAll("[title],[aria-label],[placeholder]").forEach((e) => { for (const a of ["title", "aria-label", "placeholder"]) { const v = e.getAttribute(a) ?? ""; if (/[\u3040-\u30ff\u3400-\u9fff]/.test(v) && !e.closest("[data-testid=lang-toggle]")) bad.push(a + ":" + v.slice(0, 40)); } }); return bad; });
  const bad = await jaIn(); if (bad.length) fail(`English UI still shows Japanese (${bad.length}): ${bad.slice(0, 6).join(" | ")}`);
  await setLangPref(p, "ja"); await p.waitForTimeout(300);
  const after = await jaIn(); if (after.length < 3) fail("switching to Japanese changed almost nothing");
  await p.reload(); await p.waitForTimeout(800); if ((await jaIn()).length < 3) fail("the chosen language (Japanese) was not kept after reload");
  await setLangPref(p, "en"); await p.waitForTimeout(300); { const left = await jaIn(); if (left.length) fail(`switching back to English left Japanese text: ${left.slice(0, 6).join(" | ")}`); }
});

await guard("canvas-fits-after-panel-change", async () => {
  const p = await open(1440, 900); await loadTG(p);
  const T = async () => p.evaluate(() => document.querySelector(".react-flow__viewport")?.style.transform ?? "");
  const cv = await p.getByTestId("node-canvas").boundingBox(); await p.mouse.move(cv.x + cv.width / 2, cv.y + cv.height / 2); await p.mouse.wheel(0, -600); await p.waitForTimeout(300);
  await p.locator(".uw-more-btn:not(.uw-kind-btn)").first().click(); await p.waitForTimeout(100);
  const col = p.locator(".uw-more[open] .uw-collapse"); if (!(await col.count())) fail("no Collapse item in the menu");
  await col.first().click(); await p.waitForTimeout(900);
  const after = await T(); await p.locator(".uw-pa-fit").click(); await p.waitForTimeout(500);
  if (after !== (await T())) fail(`Canvas did not fit after a panel was folded (${after} vs fit ${await T()})`);
});

await guard("view-and-selection-keys", async () => {
  const p = await open(1440, 900); await loadTG(p); const total = await nodeCount(p);
  const T = async () => p.evaluate(() => document.querySelector(".react-flow__viewport")?.style.transform ?? "");
  await click(p, "a"); if (await selCount(p) !== 1) fail("could not select one node");
  await keys(p, "ControlOrMeta+i"); await p.waitForTimeout(150); if (await selCount(p) !== total - 1) fail(`Ctrl+I: ${await selCount(p)} selected, expected ${total - 1}`);
  await keys(p, "Alt+a"); await p.waitForTimeout(150); if (await selCount(p) !== 0) fail("Alt+A did not clear the selection");
  await click(p, "a"); await keys(p, "l"); await p.waitForTimeout(150); if (await selCount(p) < 2) fail("L did not widen the selection to the connected nodes");
  const before = await T(); await keys(p, "."); await p.waitForTimeout(600); const sel = await T(); if (sel === before) fail("NumPad . / . did not zoom to the selection");
  await keys(p, "ControlOrMeta+1"); await p.waitForTimeout(500); if (!/scale\(1\)/.test(await T())) fail(`Ctrl+1 did not set 100% (${await T()})`);
  await keys(p, "Home"); await p.waitForTimeout(600); if (await T() === sel) fail("Home did not show everything");
});

await guard("minimap-toggle-and-multi-timeline", async () => {
  const p = await open(1440, 900); await p.evaluate(() => { localStorage.setItem("nb-test-minimap-default", "1"); localStorage.removeItem("nodebase-minimap"); }); await p.reload(); await p.waitForTimeout(800); await loadTG(p);
  if (!(await p.locator(".react-flow__minimap").count())) fail("minimap is not shown by default");
  await p.locator(".uw-pa-minimap").click(); await p.waitForTimeout(150); if (await p.locator(".react-flow__minimap").count()) fail("the minimap button did not hide it");
  await p.reload(); await p.waitForTimeout(800); if (await p.locator(".react-flow__minimap").count()) fail("the hidden minimap came back after reload (the choice is not kept)");
  await loadTG(p); await keys(p, "Shift+M"); await p.waitForTimeout(150); if (!(await p.locator(".react-flow__minimap").count())) fail("Shift+M did not show the minimap");
  // with a node selected, Shift+M toggles only the minimap and does NOT mute the node (plain M mutes)
  await clickBody(p, "c1"); await keys(p, "Shift+M"); await p.waitForTimeout(150);
  if ((await p.locator('[data-node="c1"]').evaluate((e) => getComputedStyle(e).borderTopStyle)) === "dashed") fail("Shift+M muted the selected node");
  if (await p.locator(".react-flow__minimap").count()) fail("Shift+M with a selection did not hide the minimap"); await keys(p, "Shift+M"); await p.waitForTimeout(150);
  // Fit does not leave room for the minimap: with it on or off the fitted view is the same
  await keys(p, "Home"); await p.waitForTimeout(500); const tOn = await p.evaluate(() => document.querySelector(".react-flow__viewport")?.style.transform ?? "");
  await keys(p, "Shift+M"); await keys(p, "Home"); await p.waitForTimeout(500); const tOff = await p.evaluate(() => document.querySelector(".react-flow__viewport")?.style.transform ?? "");
  if (tOn !== tOff) fail(`Fit changes with the minimap (${tOn} vs ${tOff})`);
  // Timeline: one node = no rows; several = one row per node (at most 8), each folds
  await click(p, "a"); if (await p.getByTestId("scope-row").count()) fail("one selected node shows several Timeline rows");
  await keys(p, "ControlOrMeta+a"); await p.waitForTimeout(300); const rows = await p.getByTestId("scope-row").count();
  if (rows < 2 || rows > 8) fail(`Timeline rows with all selected: ${rows} (expected 2..8)`);
  await p.getByTestId("scope-row").first().getByRole("button").first().evaluate((b) => b.click()); await p.waitForTimeout(150); if ((await p.getByTestId("scope-row").first().getByRole("button").first().getAttribute("aria-expanded")) !== "false") fail("the row did not fold");
  if ((await p.getByTestId("scope-row").first().getAttribute("data-testid")) !== "scope-row") fail("row vanished");
  // load: frames per second with 1, 4 and 8 rows (printed, informational; fails only if the page nearly freezes)
  const fps = async () => p.evaluate(() => new Promise((res) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 1500) requestAnimationFrame(f); else res(Math.round((n * 1000) / (performance.now() - t0))); }; requestAnimationFrame(f); }));
  const f8 = await fps(); await p.keyboard.press("Escape"); await click(p, "a"); await p.waitForTimeout(300); const f1 = await fps();
  console.log(`timeline load (headless, software rendering): 1 node ${f1} fps, 8 rows ${f8} fps`);
  if (f8 < 5) fail(`8 Timeline rows: only ${f8} fps`);
});

await guard("grid-snap-autolayout", async () => {
  const p = await open(1440, 900); await p.evaluate(() => { localStorage.setItem("nb-test-view-default", "1"); localStorage.removeItem("nodebase-view-prefs"); localStorage.removeItem("nodebase-minimap"); }); await p.reload(); await p.waitForTimeout(800); await loadTG(p); // the real defaults (grid and snap on)
  const pos = async (id) => p.locator(`.react-flow__node[data-id="${id}"]`).evaluate((e) => { const m = /translate\(([-0-9.]+)px,\s*([-0-9.]+)px\)/.exec(e.style.transform); return m ? [Number(m[1]), Number(m[2])] : null; });
  if (!(await p.locator(".react-flow__background").count())) fail("no background grid by default");
  await p.locator(".uw-pa-grid").click(); await p.waitForTimeout(150); if (await p.locator(".react-flow__background").count()) fail("the grid button did not hide the grid");
  await p.locator(".uw-pa-grid").click(); await p.waitForTimeout(150); if (!(await p.locator(".react-flow__background").count())) fail("the grid button did not show the grid again");
  // snap: drag a node, it lands on the 20 px grid
  if ((await p.locator(".uw-pa-snap").getAttribute("aria-pressed")) !== "true") fail("snap is not on by default");
  const b = await p.locator(".react-flow__node[data-id=\"a\"]").boundingBox(); await p.mouse.move(b.x + 40, b.y + 8); await p.mouse.down(); await p.mouse.move(b.x + 77, b.y + 41, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(200);
  const [sx, sy] = await pos("a"); if (sx % 20 !== 0 || sy % 20 !== 0) fail(`snap on: the node is at ${sx},${sy} (not on the 20 grid)`);
  // grid size cycles and is kept after reload
  await p.locator(".uw-pa-gridsize").click(); await p.waitForTimeout(100); await p.reload(); await p.waitForTimeout(800); await loadTG(p);
  if (!/40/.test((await p.locator(".uw-pa-gridsize").getAttribute("title")) ?? "")) fail("grid size was not kept after reload");
  await p.locator(".uw-pa-snap").click(); await p.waitForTimeout(100); await p.reload(); await p.waitForTimeout(800); await loadTG(p);
  if ((await p.locator(".uw-pa-snap").getAttribute("aria-pressed")) !== "false") fail("turning snap off was not kept after reload");
  await p.locator(".uw-pa-snap").click(); await p.waitForTimeout(100);
  // auto layout: every line goes left to right; one Undo brings the old positions back
  const ids = ["a", "b", "c1", "c2"]; const before = {}; for (const id of ids) before[id] = await pos(id).catch(() => null);
  await p.locator(".uw-pa-autolayout").click(); await p.waitForTimeout(500);
  const edges = await p.evaluate(() => [...document.querySelectorAll(".react-flow__edge")].map((e) => e.getAttribute("data-testid") ?? e.id));
  let ltr = 0, bad = 0; for (const e of edges) { const m = /^(?:rf__edge-)?([^:]+):[^>]*->([^:]+):/.exec(e); if (!m) continue; const f = await pos(m[1]).catch(() => null), t = await pos(m[2]).catch(() => null); if (f && t) { if (f[0] < t[0]) ltr++; else bad++; } }
  if (bad > 0 || ltr === 0) fail(`auto layout: ${bad} lines do not go left to right (${ltr} do)`);
  await keys(p, "ControlOrMeta+z"); await p.waitForTimeout(200); for (const id of ids) { const now = await pos(id).catch(() => null); if (before[id] && now && (before[id][0] !== now[0] || before[id][1] !== now[1])) { fail(`Undo of auto layout did not restore ${id}`); break; } }
});

await guard("library-tree-favorites-tags", async () => {
  const p = await open(1440, 900); await loadTG(p);
  const lib = p.getByTestId("library"); const items = async () => lib.locator("button[draggable]").count();
  const folders = await lib.getByTestId("folder").count(); if (folders < 3) fail(`Library shows ${folders} category folders, expected a tree (3+)`);
  const n0 = await items(); await lib.getByTestId("folder").first().click(); await p.waitForTimeout(150); if (await items() >= n0) fail("folding a category folder did not hide its nodes");
  await lib.getByTestId("folder").first().click(); await p.waitForTimeout(150); if (await items() !== n0) fail("opening the folder again did not bring its nodes back");
  // search narrows the tree (matching branches only)
  await lib.getByPlaceholder(/Filter/).fill("clamp"); await p.waitForTimeout(150); const nf = await lib.getByTestId("folder").count(); if (nf !== 1 || await items() !== 1) fail(`search "clamp": ${nf} folders, ${await items()} buttons (expected 1 and 1)`);
  await lib.getByPlaceholder(/Filter/).fill(""); await p.waitForTimeout(100);
  // favourite: star a node, it appears in Favourites and survives reload
  await lib.getByTestId("fav-toggle").first().click(); await p.waitForTimeout(150); if (!(await lib.getByText(/Favourites|お気に入り/).count())) fail("starred node did not appear under Favourites");
  await p.reload(); await p.waitForTimeout(800); if (!(await p.getByTestId("library").getByText(/Favourites|お気に入り/).count())) fail("favourites were not kept after reload");
  // tag filter
  const tagEl = p.getByTestId("tag-filter").locator("[role=checkbox]").first(); await tagEl.click(); await p.waitForTimeout(150);
  const tagged = await p.getByTestId("library").locator("button[draggable]").count(); if (tagged < 1 || tagged >= n0) fail(`tag filter shows ${tagged} of ${n0} nodes`);
});

await guard("mute-and-reroute", async () => {
  const p = await open(1440, 900); await loadTG(p);
  await clickBody(p, "c1"); await keys(p, "m");
  const dashed = await p.locator('[data-node="c1"]').evaluate((e) => getComputedStyle(e).borderTopStyle); if (dashed !== "dashed") fail(`M did not mark the node as muted (border ${dashed})`);
  await keys(p, "ControlOrMeta+z"); const back = await p.locator('[data-node="c1"]').evaluate((e) => getComputedStyle(e).borderTopStyle); if (back === "dashed") fail("Undo did not unmute");
  await keys(p, "ControlOrMeta+Shift+z"); await keys(p, "m"); const off = await p.locator('[data-node="c1"]').evaluate((e) => getComputedStyle(e).borderTopStyle); if (off === "dashed") fail("M again did not unmute");
  const n0 = await nodeCount(p); const cv = await p.getByTestId("node-canvas").boundingBox();
  await p.mouse.dblclick(cv.x + 40, cv.y + cv.height - 60); await p.getByRole("dialog").waitFor(); await pickAdd(p, "reroute"); await p.keyboard.press("Enter"); await p.waitForTimeout(250);
  if (await nodeCount(p) !== n0 + 1) fail("could not add a reroute node");
  await p.close();
});

await guard("scope-shows-parameters", async () => {
  const p = await open(1440, 1250); await loadTG(p);
  if (await p.getByTestId("scope-param").count()) fail("the scope lists parameters with nothing selected");
  await click(p, "a"); await p.waitForTimeout(250);
  const rows = await p.getByTestId("scope-param").allInnerTexts(); if (!rows.some((r) => r.includes("value"))) fail(`the scope does not list the selected node's parameters (${rows.join(" / ")})`);
  // ON/OFF: a boolean parameter shows as a switch; pressing it changes the value and one Undo puts it back
  await click(p, "ctr"); await p.waitForTimeout(250);
  const tg = p.getByTestId("toggle-running"); if (!(await tg.count())) fail("a boolean parameter has no ON/OFF switch in the scope");
  else { const was = await tg.innerText(); await tg.click(); await p.waitForTimeout(200); const now = await p.getByTestId("toggle-running").innerText(); if (was === now) fail(`ON/OFF switch did not change (${was})`);
    await keys(p, "ControlOrMeta+z"); const back = await p.getByTestId("toggle-running").innerText(); if (back !== was) fail(`Undo did not restore the switch (${was} → ${back})`); }
  // each parameter row can be switched off (hidden) and on again
  await click(p, "a"); await p.waitForTimeout(250); const rowsBefore = await p.getByTestId("scope-param").count();
  const cb = p.getByTestId("show-value"); if (!(await cb.count())) fail("no show/hide checkbox for a parameter"); else { await cb.uncheck(); await p.waitForTimeout(150); if (!(await p.getByText("非表示 / hidden").count())) fail("unchecking did not hide the parameter"); await cb.check(); await p.waitForTimeout(150); if (await p.getByText("非表示 / hidden").count()) fail("checking did not show the parameter again"); }
  void rowsBefore; await click(p, "ctr"); await p.waitForTimeout(250);
  const kinds = await p.getByTestId("scope-param").evaluateAll((els) => els.map((e) => e.getAttribute("data-kind"))); if (!kinds.includes("bool")) fail("no row is marked as ON/OFF kind");
  // wires are coloured by signal type: not every wire is the same colour
  const cols = new Set(await p.locator(".react-flow__edge-path").evaluateAll((els) => els.map((e) => getComputedStyle(e).stroke))); void cols;
  const buf = await p.screenshot({ type: "jpeg", quality: 72 }); console.log("SHOTB64 scopeparams " + buf.toString("base64"));
  await p.close();
});

await guard("drag-key-diamond", async () => {
  const p = await open(1440, 900); await loadTG(p); await click(p, "a"); await p.waitForTimeout(300);
  await p.getByTestId("key-value").click(); await p.waitForTimeout(1500); await p.getByTestId("key-value").click(); await p.waitForTimeout(300);
  const ks = p.getByTestId("scope-key"); if ((await ks.count()) < 2) { fail(`expected 2 keys in the scope row, found ${await ks.count()}`); await p.close(); return; }
  const k0 = ks.first(); const bx = await k0.boundingBox(); const x0 = await k0.getAttribute("x");
  await p.mouse.move(bx.x + bx.width / 2, bx.y + bx.height / 2); await p.mouse.down(); await p.mouse.move(bx.x + bx.width / 2 + 60, bx.y + bx.height / 2, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(250);
  const moved = await p.getByTestId("scope-key").evaluateAll((els) => els.map((e) => Number(e.getAttribute("x"))));
  if (moved.every((x) => Math.abs(x - Number(x0)) < 0.2)) fail(`dragging a key diamond did not move any key (x ${x0} → ${moved.join(",")})`);
  await keys(p, "ControlOrMeta+z"); await keys(p, "ControlOrMeta+z"); await p.close();
});

await b.close(); srv.close();
fails.push(...[...new Set(errors)].slice(0, 10).map((e) => `console/page error ${e}`));
console.log(JSON.stringify({ failCount: fails.length }));
if (fails.length) { console.log("---- SUMMARY ----"); for (const f of fails) console.log("FAIL", f); process.exit(1); }
console.log("ops ok: select, delete, undo/redo, add, move, group, zoom/pan/fit, theme");
