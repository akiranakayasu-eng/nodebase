import { planDepth, type PlannedStep } from "./depth";
import { pickPath } from "./schema";
import type { DemoAction, DemoScenario, DemoStep, DemoTarget, DemoWait, Depth } from "./schema";

/** What the app/host gives the runner. All of it is the app's or the overlay's; the runner knows no app and no DOM. */
export interface DemoHost {
  /** Run a registered tool (the assistant's registry). The runner never calls a tool the validator would refuse; `dryRun` is always true here. */
  callTool(id: string, args: Record<string, unknown>, opts: { dryRun: true }): Promise<{ ok: true; result?: unknown } | { ok: false; reason: string }>;
  /** Do a UI gesture found by data-testid. */
  ui(action: Exclude<DemoAction, { tool: string }>): Promise<void>;
  /** Light up a target (or null for none). Never moves anything. */
  highlight(target: DemoTarget | null, mode: "do" | "point"): void;
  /** Show the caption of the step (null = none) and the note kept on screen. */
  caption(text: string | null, note: string | null, step: DemoStep | null): void;
  /** Wait for time or frames (a test host returns at once). */
  wait(w: DemoWait, speed: number): Promise<void>;
  /** A copy of the demo project state (taken at the start of each chapter) and a way back to it. */
  snapshot(): Promise<unknown>;
  restore(token: unknown): Promise<void>;
}
export type RunnerStatus = "idle" | "playing" | "paused" | "ended" | "failed";
export interface RunnerState { status: RunnerStatus; depth: Depth; speed: number; lang: "en" | "ja"; chapter: number; /** how many chapters the scenario has */ chapters: number; step: number; total: number; shown: number; error?: string }
type Listener = (s: RunnerState) => void;

/**
 * The play state machine. Steps play in order at the chosen depth: shown steps get a caption, light the target, do the action and check `expect`;
 * deeper steps that change state are applied silently. "Back" restores the chapter's checkpoint and fast-forwards (silently) to the step before.
 * A failed `do` or `expect` stops the run with `failed` and the reason (CI treats it as a broken demo).
 */
export function createDemoRunner(scenario: DemoScenario, host: DemoHost, init: { depth?: Depth; lang?: "en" | "ja"; speed?: number; chapterDepth?: Record<string, Depth> } = {}) {
  let depth: Depth = init.depth ?? 2, lang = init.lang ?? "en", speed = init.speed ?? 1; const overrides = { ...(init.chapterDepth ?? {}) };
  let plan: PlannedStep[] = planDepth(scenario, depth, overrides); let pos = 0; let status: RunnerStatus = "idle"; let error: string | undefined;
  const checkpoints = new Map<number, unknown>(); let running = false; let cancel = 0; const subs = new Set<Listener>();
  const state = (): RunnerState => { const cur = plan[Math.min(pos, plan.length - 1)]; return { status, depth, speed, lang, chapter: cur?.chapterIndex ?? 0, chapters: scenario.chapters.length, step: pos, total: plan.length, shown: plan.filter((p) => p.play === "show").length, error }; };
  // The same object while nothing changed (React's useSyncExternalStore needs a stable snapshot).
  let last: RunnerState | null = null; const stable = (): RunnerState => { const n = state(); if (!last || JSON.stringify(last) !== JSON.stringify(n)) last = n; return last; };
  const emit = () => { const s = stable(); subs.forEach((f) => f(s)); };
  const text = (b: { en: string; ja: string } | undefined) => (b ? b[lang] : null);
  const replan = () => { const id = plan[pos]?.step.id; plan = planDepth(scenario, depth, overrides); const i = id ? plan.findIndex((p) => p.step.id === id) : -1; pos = i >= 0 ? i : Math.min(pos, plan.length); };

  async function exec(p: PlannedStep, silent: boolean): Promise<void> {
    const st = p.step; const act = st.mode === "point" ? undefined : st.do;
    if (!silent) { host.highlight(st.target ?? null, st.mode === "point" ? "point" : "do"); host.caption(text(st.say), text(st.note) ?? text(p.chapter.note), st); }
    if (act) {
      if ("tool" in act) { const r = await host.callTool(act.tool, act.args ?? {}, { dryRun: true }); if (!r.ok) throw new Error(`${st.id}: tool ${act.tool} failed: ${r.reason}`); }
      else await host.ui(act);
    }
    if (st.wait) await host.wait(st.wait, speed);
    if (st.expect) { const r = await host.callTool(st.expect.tool, st.expect.args ?? {}, { dryRun: true }); if (!r.ok) throw new Error(`${st.id}: expect tool failed: ${r.reason}`); const got = pickPath(r.result, st.expect.path); if (JSON.stringify(got) !== JSON.stringify(st.expect.equals)) throw new Error(`${st.id}: expected ${JSON.stringify(st.expect.equals)} but got ${JSON.stringify(got)}`); }
    if (!silent && st.hold) await host.wait({ ms: st.hold }, speed);
  }
  /** Take the chapter's checkpoint when its first step is about to run. */
  async function checkpoint(i: number) { const p = plan[i]; const first = i === 0 || plan[i - 1].chapterIndex !== p.chapterIndex; if (first && !checkpoints.has(p.chapterIndex)) checkpoints.set(p.chapterIndex, await host.snapshot()); }
  async function loop(token: number) {
    if (running) return; running = true;
    try {
      while (status === "playing" && token === cancel && pos < plan.length) {
        const p = plan[pos]; await checkpoint(pos);
        if (p.play !== "skip") await exec(p, p.play === "apply");
        if (token !== cancel) break; pos++; emit();
      }
      if (token === cancel && status === "playing") { status = "ended"; host.highlight(null, "do"); host.caption(null, null, null); }
    } catch (e) { status = "failed"; error = String((e as Error).message ?? e); host.highlight(null, "do"); }
    finally { running = false; emit(); }
  }
  const api = {
    get state() { return stable(); }, subscribe(f: Listener) { subs.add(f); return () => { subs.delete(f); }; },
    play() { if (status === "ended") { pos = 0; checkpoints.clear(); } if (status === "failed") return; status = "playing"; cancel++; emit(); void loop(cancel); },
    pause() { if (status !== "playing") return; status = "paused"; cancel++; emit(); },
    /** Run to the end and resolve (for CI). */
    async runAll() { api.play(); while (running || status === "playing") await new Promise((r) => setTimeout(r, 0)); return state(); },
    async next() { if (status === "playing") api.pause(); if (pos >= plan.length) return; status = "paused"; try { await checkpoint(pos); await exec(plan[pos], plan[pos].play === "apply"); pos++; } catch (e) { status = "failed"; error = String((e as Error).message ?? e); } emit(); },
    /** Back one shown step: restore the chapter's checkpoint and silently replay up to the previous shown step. */
    async back() {
      if (status === "playing") api.pause(); status = "paused";
      let target = pos - 1; while (target > 0 && plan[target].play !== "show") target--; if (target < 0) target = 0;
      const ch = plan[target].chapterIndex; const cp = checkpoints.get(ch);
      if (cp !== undefined) await host.restore(cp); const start = plan.findIndex((p) => p.chapterIndex === ch);
      try { for (let i = start; i < target; i++) if (plan[i].play !== "skip") await exec(plan[i], true); } catch (e) { status = "failed"; error = String((e as Error).message ?? e); }
      pos = target; host.highlight(null, "do"); host.caption(null, null, null); emit();
    },
    setDepth(d: Depth) { depth = d; replan(); emit(); }, setChapterDepth(id: string, d: Depth) { overrides[id] = d; replan(); emit(); },
    setSpeed(x: number) { speed = x; emit(); }, setLang(l: "en" | "ja") { lang = l; emit(); },
    stop() { cancel++; status = "idle"; pos = 0; error = undefined; host.highlight(null, "do"); host.caption(null, null, null); emit(); },
  };
  return api;
}
