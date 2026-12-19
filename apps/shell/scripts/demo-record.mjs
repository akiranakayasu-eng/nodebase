// demo-record.mjs — films every auto-demo scenario (release time only): one video per scenario × depth × language, a WebVTT caption file next to it, a chapters.json,
// and (when ffmpeg is there) one video + one caption file per chapter. Headless, muted (no audio is recorded), nothing is shown on anyone's screen.
// 自動デモの動画化（リリース時のみ）: シナリオ × 深さ × 言語ごとに動画と WebVTT 字幕、章の区切り（chapters.json）を作り、ffmpeg があれば章ごとにも切る。
// Same page contract as demo-check.mjs, plus `show(runner)` on each scenario (the page puts the overlay on that runner). The scenario's own timing (speed 1) drives the clock;
// no zoom or pan, a fixed viewport. Output: OUT (default demo-out/) / <scenario> / depth<d>-<lang>/…
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, mkdir, writeFile, rename, readdir } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import path from "node:path";
const root = path.resolve("dist/renderer"); const OUT = path.resolve(process.env.OUT || "demo-out");
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm" };
const srv = createServer(async (q, r) => { try { const f = path.join(root, q.url === "/" ? "index.html" : q.url.split("?")[0]); r.setHeader("content-type", types[path.extname(f)] ?? "application/octet-stream"); r.end(await readFile(f)); } catch { r.statusCode = 404; r.end(); } }).listen(0);
await new Promise((r) => srv.on("listening", r));
const url = `http://localhost:${srv.address().port}/`;
const routes = (process.env.DEMO_ROUTES || "#demo-run").split(","); const depths = (process.env.DEMO_DEPTHS || "1,2,3").split(",").map(Number); const langs = (process.env.DEMO_LANGS || "en,ja").split(",");
const W = Number(process.env.DEMO_W || 1280), H = Number(process.env.DEMO_H || 720); const speed = Number(process.env.DEMO_SPEED || 1);
let ffmpeg = false; try { execFileSync("ffmpeg", ["-version"], { stdio: "ignore" }); ffmpeg = true; } catch { /* no ffmpeg: whole-run videos only */ }
const b = await chromium.launch({ args: ["--mute-audio"], ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}) });
const ts = (s) => { const t = Math.max(0, s), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), x = t % 60; return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${x.toFixed(3).padStart(6, "0")}`; };
const vtt = (cues, from = 0, to = Infinity) => "WEBVTT\n\n" + cues.filter((c) => c.end > from && c.start < to).map((c, i) => `${i + 1}\n${ts(Math.max(c.start, from) - from)} --> ${ts(Math.min(c.end, to) - from)}\n${c.text}\n`).join("\n");
let made = 0, failed = 0;
for (const route of routes) {
  const probe = await b.newPage(); await probe.goto(url + route); await probe.waitForFunction(() => window.__demoCheck, null, { timeout: 15000 }).catch(() => {});
  const list = await probe.evaluate(() => (window.__demoCheck ? window.__demoCheck.scenarios.map((s) => ({ id: s.id, show: typeof s.show === "function", chapters: s.scenario.chapters.map((c) => ({ id: c.id, title: c.title })) })) : null)); await probe.close();
  if (!list) { console.log(`✗ ${route}: no window.__demoCheck`); failed++; continue; }
  for (const sc of list) { if (!sc.show) { console.log(`✗ ${route} ${sc.id}: the scenario has no show(runner)`); failed++; continue; }
    for (const depth of depths) for (const lang of langs) {
      const dir = path.join(OUT, sc.id, `depth${depth}-${lang}`); await mkdir(dir, { recursive: true });
      const ctx = await b.newContext({ viewport: { width: W, height: H }, recordVideo: { dir, size: { width: W, height: H } } }); const t0 = Date.now(); const p = await ctx.newPage();
      await p.addInitScript((l) => localStorage.setItem("nodebase-lang", l), lang); await p.goto(url + route); await p.waitForFunction(() => window.__demoCheck, null, { timeout: 15000 }); await p.waitForTimeout(500);
      const base = Date.now() - t0; // video time = ms since the page was made
      const res = await p.evaluate(async ({ id, depth, lang, speed }) => {
        const dc = window.__demoCheck, s = dc.scenarios.find((x) => x.id === id); await s.reset(); const runner = s.make(depth, lang); runner.setSpeed?.(speed); s.show(runner);
        const T = () => performance.now(); const t0 = T(); const cues = []; const chapters = []; let cap = null; let lastCh = -1;
        const sample = () => { const el = document.querySelector("[data-testid=demo-caption]"); const txt = (el?.textContent || "").trim(); const now = (T() - t0) / 1000; if (cap && cap.text !== txt) { cap.end = now; cues.push(cap); cap = null; } if (!cap && txt) cap = { start: now, end: now, text: txt }; };
        const iv = setInterval(sample, 50); runner.subscribe((st) => { if (st.status === "playing" && st.chapter !== lastCh) { lastCh = st.chapter; chapters.push({ index: st.chapter, start: (T() - t0) / 1000 }); } });
        const st = await runner.runAll(); sample(); const end = (T() - t0) / 1000; if (cap) { cap.end = end; cues.push(cap); } clearInterval(iv);
        chapters.forEach((c, i) => { c.end = i + 1 < chapters.length ? chapters[i + 1].start : end; });
        return { status: st.status, error: st.error, cues, chapters, end, startedAt: t0 };
      }, { id: sc.id, depth, lang, speed });
      const startOffset = base / 1000 + 0.0; // the runner's t=0 is about when evaluate began; captions are in seconds from there
      await p.waitForTimeout(400); const video = p.video(); await ctx.close(); const vpath = await video.path();
      const full = path.join(dir, "full.webm"); await rename(vpath, full).catch((e) => console.log("  video not saved: " + String(e.message).slice(0, 160)));
      const cues = res.cues.map((c) => ({ ...c, start: c.start + startOffset, end: c.end + startOffset })); const chs = res.chapters.map((c) => ({ ...c, id: sc.chapters[c.index]?.id, title: sc.chapters[c.index]?.title?.[lang], start: c.start + startOffset, end: c.end + startOffset }));
      await writeFile(path.join(dir, "full.vtt"), vtt(cues)); await writeFile(path.join(dir, "chapters.json"), JSON.stringify({ scenario: sc.id, depth, lang, status: res.status, chapters: chs }, null, 2));
      if (ffmpeg) for (const c of chs) { const n = String(c.index + 1).padStart(2, "0"); const out = path.join(dir, `chapter-${n}-${c.id}.webm`); try { execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", full, "-ss", String(Math.max(0, c.start - 0.2)), "-to", String(c.end + 0.2), "-an", "-c:v", "libvpx", "-b:v", "1M", out]); await writeFile(path.join(dir, `chapter-${n}-${c.id}.vtt`), vtt(cues, Math.max(0, c.start - 0.2), c.end + 0.2)); } catch (e) { console.log(`  ffmpeg failed for ${c.id}: ${String(e.message).slice(0, 120)}`); } }
      const bad = res.status !== "ended"; if (bad) failed++; else made++;
      console.log(`${bad ? "✗" : "✓"} ${sc.id} depth ${depth} ${lang}: ${res.end.toFixed(1)} s, ${cues.length} captions, ${chs.length} chapters${bad ? " — " + res.status + " " + (res.error || "") : ""}`);
    } }
}
await b.close(); srv.close();
console.log(`\n${made} recording(s) in ${OUT}${failed ? `, ${failed} failed` : ""}`); process.exit(failed ? 1 : 0);
