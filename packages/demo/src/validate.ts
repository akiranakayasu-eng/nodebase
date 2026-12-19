import { DEMO_SCHEMA, type DemoScenario } from "./schema";

export interface DemoIssue { path: string; code: string; message: string }
/** What the app tells the validator it has (all optional; a missing list skips that check). */
export interface ValidateContext {
  /** Registered tools: id -> risk class of @nodebase/assistant ("read" | "edit" | "device"). */
  tools?: Record<string, { risk: "read" | "edit" | "device" }>;
  /** data-testid values that exist in the app (from a CI crawl or the app's own list). */
  testids?: ReadonlySet<string>;
}
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown): v is string => typeof v === "string" && v.trim() !== "";
const ID = /^[a-z0-9][a-z0-9._-]*$/;

/** Check a scenario (any JSON) against nodebase.demo/1. Returns every problem found; an empty list means it is valid. */
export function validateScenario(input: unknown, ctx: ValidateContext = {}): DemoIssue[] {
  const out: DemoIssue[] = []; const bad = (path: string, code: string, message: string) => out.push({ path, code, message });
  if (!isObj(input)) { bad("", "type", "the scenario must be an object"); return out; }
  const s = input;
  const bi = (v: unknown, path: string) => { if (!isObj(v)) { bad(path, "bilingual", "needs { en, ja }"); return; } for (const k of ["en", "ja"]) if (!str(v[k])) bad(`${path}.${k}`, "bilingual", `the ${k === "en" ? "English" : "Japanese"} text is missing`); };
  if (s.schema !== DEMO_SCHEMA) bad("schema", "schema", `must be "${DEMO_SCHEMA}"`);
  if (!str(s.id) || !ID.test(s.id)) bad("id", "id", "needs a lowercase id such as \"grasp-cup\"");
  bi(s.title, "title");
  if (s.project !== undefined && !str(s.project)) bad("project", "type", "must be a non-empty string");
  const forbid = new Set<string>();
  if (s.forbid !== undefined) { if (!Array.isArray(s.forbid)) bad("forbid", "type", "must be a list"); else s.forbid.forEach((f, i) => { if (isObj(f) && str(f.testid)) forbid.add(f.testid); else bad(`forbid[${i}]`, "type", "needs { testid }"); }); }
  if (s.inputs !== undefined) {
    if (!isObj(s.inputs)) bad("inputs", "type", "must be an object");
    else for (const [k, d] of Object.entries(s.inputs)) {
      const p = `inputs.${k}`; if (!isObj(d)) { bad(p, "type", "must be an object"); continue; }
      const pts = (min: number) => { if (!Array.isArray(d.points) || d.points.length < min || !d.points.every((q) => Array.isArray(q) && q.length === 2 && q.every((n) => Number.isFinite(n)))) bad(`${p}.points`, "points", `needs at least ${min} [x, y] pairs of numbers`); };
      if (d.synth === "beat") { if (!(Number(d.bpm) > 0 && Number(d.bpm) <= 400)) bad(`${p}.bpm`, "range", "bpm must be 1..400"); }
      else if (d.synth === "curve") pts(2); else if (d.synth === "path") { pts(2); if (d.period !== undefined && !(Number(d.period) > 0)) bad(`${p}.period`, "range", "period must be above 0"); }
      else bad(`${p}.synth`, "synth", 'must be "beat", "curve" or "path"');
    }
  }
  if (!Array.isArray(s.chapters) || !s.chapters.length) { bad("chapters", "chapters", "needs at least one chapter"); return out; }
  const chapterIds = new Set<string>(), stepIds = new Set<string>();
  s.chapters.forEach((c, ci) => {
    const cp = `chapters[${ci}]`; if (!isObj(c)) { bad(cp, "type", "must be an object"); return; }
    if (!str(c.id) || !ID.test(c.id)) bad(`${cp}.id`, "id", "needs a lowercase id"); else if (chapterIds.has(c.id)) bad(`${cp}.id`, "duplicate", `chapter id "${c.id}" is used twice`); else chapterIds.add(c.id);
    bi(c.title, `${cp}.title`); if (c.note !== undefined) bi(c.note, `${cp}.note`);
    if (!Array.isArray(c.steps) || !c.steps.length) { bad(`${cp}.steps`, "steps", "needs at least one step"); return; }
    c.steps.forEach((st, si) => {
      const sp = `${cp}.steps[${si}]`; if (!isObj(st)) { bad(sp, "type", "must be an object"); return; }
      if (!str(st.id) || !ID.test(st.id)) bad(`${sp}.id`, "id", "needs a lowercase id"); else if (stepIds.has(st.id)) bad(`${sp}.id`, "duplicate", `step id "${st.id}" is used twice`); else stepIds.add(st.id);
      if (st.depth !== 1 && st.depth !== 2 && st.depth !== 3) bad(`${sp}.depth`, "depth", "must be 1, 2 or 3");
      bi(st.say, `${sp}.say`); if (st.note !== undefined) bi(st.note, `${sp}.note`);
      if (st.mode !== undefined && st.mode !== "do" && st.mode !== "point") bad(`${sp}.mode`, "mode", 'must be "do" or "point"');
      if (st.hold !== undefined && !(Number(st.hold) >= 0 && Number(st.hold) <= 60000)) bad(`${sp}.hold`, "range", "hold must be 0..60000 ms");
      let tid: string | undefined;
      if (st.target !== undefined) {
        const t = st.target; const keys = isObj(t) ? ["testid", "node", "panel"].filter((k) => str(t[k])) : [];
        if (keys.length !== 1) bad(`${sp}.target`, "target", "needs exactly one of { testid } { node } { panel }"); else if (keys[0] === "testid") { tid = (t as { testid: string }).testid; if (ctx.testids && !ctx.testids.has(tid)) bad(`${sp}.target.testid`, "unknown-testid", `"${tid}" is not in the app`); }
      }
      if (st.wait !== undefined) { const w = st.wait; if (!isObj(w) || (!(Number(w.ms) >= 0) && !(Number(w.frames) >= 0)) || (w.ms !== undefined && w.frames !== undefined)) bad(`${sp}.wait`, "wait", "needs one of { ms } { frames } (a number, 0 or more)"); }
      const tool = (id: unknown, p: string) => {
        if (!str(id)) { bad(p, "tool", "needs a tool id"); return; }
        if (ctx.tools) { const t = ctx.tools[id]; if (!t) bad(p, "unknown-tool", `tool "${id}" is not registered`); else if (t.risk === "device") bad(p, "device-tool", `tool "${id}" acts on a device: a demo may never call it`); }
      };
      if (st.do !== undefined) {
        const d = st.do;
        if (st.mode === "point") bad(`${sp}.do`, "point-do", 'a step with mode "point" only points: it cannot have "do"');
        if (!isObj(d)) bad(`${sp}.do`, "type", "must be an object");
        else if ("tool" in d) { tool(d.tool, `${sp}.do.tool`); if (d.args !== undefined && !isObj(d.args)) bad(`${sp}.do.args`, "type", "args must be an object"); }
        else if (d.ui === "click" || d.ui === "type" || d.ui === "drag") {
          if (!str(d.testid)) bad(`${sp}.do.testid`, "testid", "needs a testid"); else { if (forbid.has(d.testid)) bad(`${sp}.do.testid`, "forbidden", `"${d.testid}" is on the scenario's forbid list`); if (ctx.testids && !ctx.testids.has(d.testid)) bad(`${sp}.do.testid`, "unknown-testid", `"${d.testid}" is not in the app`); }
          if (d.ui === "type" && typeof d.text !== "string") bad(`${sp}.do.text`, "type", "needs the text to type");
          if (d.ui === "drag") { const to = d.to; if (!isObj(to) || (!str(to.testid) && !(Number.isFinite(to.dx) && Number.isFinite(to.dy)))) bad(`${sp}.do.to`, "drag", "needs { testid } or { dx, dy }"); else if (str(to.testid) && forbid.has(to.testid)) bad(`${sp}.do.to`, "forbidden", `"${to.testid}" is on the scenario's forbid list`); }
        } else if (d.ui === "key") { if (!str(d.keys)) bad(`${sp}.do.keys`, "type", "needs the keys, e.g. \"Space\""); }
        else bad(`${sp}.do`, "action", 'needs { tool } or { ui: "click" | "type" | "key" | "drag" }');
        if (tid && forbid.has(tid) && st.mode !== "point") bad(`${sp}.target`, "forbidden", `"${tid}" is on the forbid list: only mode "point" may aim at it`);
      }
      if (st.expect !== undefined) { const e = st.expect; if (!isObj(e)) bad(`${sp}.expect`, "type", "must be an object"); else { tool(e.tool, `${sp}.expect.tool`); if (e.path !== undefined && (!str(e.path) || !/^[A-Za-z0-9_.\[\]-]+$/.test(e.path))) bad(`${sp}.expect.path`, "path", "path must look like a.b[2].c"); if (!("equals" in e)) bad(`${sp}.expect.equals`, "type", "needs the value that must hold"); } }
    });
  });
  return out;
}
/** Convenience: parse JSON text and validate it (a syntax error is reported as one issue). */
export function validateScenarioText(text: string, ctx?: ValidateContext): { scenario?: DemoScenario; issues: DemoIssue[] } {
  let v: unknown; try { v = JSON.parse(text); } catch (e) { return { issues: [{ path: "", code: "json", message: String((e as Error).message) }] }; }
  const issues = validateScenario(v, ctx); return { scenario: issues.length ? undefined : (v as DemoScenario), issues };
}
