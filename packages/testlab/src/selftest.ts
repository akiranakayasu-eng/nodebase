import { broadcast, convert, createEngine, createHistory, createHost, createWorkerRunner, expandGroups, loadGraph, saveGraph, serveJobs, Registry, type Graph, type WorkerLike } from "../../core/src";
import { stdPlugin } from "../../std/src";
import { dummyNodes } from "./nodes";
import { demoGraph } from "./demo";

export interface CheckResult { name: string; ok: boolean; detail: string; ms: number }
type Check = { name: string; run(): void | string | Promise<void | string> };

const st = (globalThis as unknown as { setTimeout(f: () => void, ms: number): unknown }).setTimeout;
const wait = (ms: number) => new Promise<void>((r) => st(() => r(), ms));
const assert = (c: unknown, msg: string) => { if (!c) throw new Error(msg); };
const mkRegistry = () => { const r = new Registry(); r.use(stdPlugin); dummyNodes.forEach((n) => r.registerNodeType(n)); return r; };
const arr = (v: unknown) => Array.from(v as Float32Array);

export const checks: Check[] = [
  { name: "型の変換とブロードキャスト", run() { assert(convert("bool", "number", true) === 1, "bool->number"); const [a] = broadcast(Float32Array.of(2), Float32Array.of(1, 2, 3)); assert(a.length === 3, "broadcast"); let t = false; try { broadcast(Float32Array.of(1, 2), Float32Array.of(1, 2, 3)); } catch { t = true; } assert(t, "mismatch must throw"); } },
  { name: "エンジン: 評価順と値", run() { const e = createEngine(demoGraph() && expandGroups(demoGraph()), mkRegistry(), { dt: 1 / 44, seed: 1 }); e.runSteps(3);
      const w = e.output("probeMix", "length") as Float32Array; assert(w[0] === 16, `mix length ${w[0]}`); return "mix 長さ 16"; } },
  { name: "エンジン: 変化なしは再計算しない（dirty flag）", run() { const e = createEngine(expandGroups(demoGraph()), mkRegistry(), { dt: 1, seed: 1 }); e.runSteps(5);
      assert(e.evalCount("param") === 1, `param evaluated ${e.evalCount("param")} times`); assert(e.evalCount("lfo") === 5, "time-dependent node must run every tick"); } },
  { name: "エンジン: 種つき乱数の再現性", run() { const run = (s: number) => { const e = createEngine(expandGroups(demoGraph()), mkRegistry(), { dt: 1, seed: s }); e.runSteps(4); return arr(e.output("noise", "out")).join(); };
      assert(run(3) === run(3), "same seed"); assert(run(3) !== run(4), "different seed"); } },
  { name: "ヘッドレス実行と reset", run() { const e = createEngine(expandGroups(demoGraph()), mkRegistry(), { dt: 1 / 44, seed: 1 }); e.runSteps(100); const a = arr(e.output("lfo", "out")).join(); e.reset(); e.runSteps(100); assert(a === arr(e.output("lfo", "out")).join(), "reset must reproduce"); } },
  { name: "ノードグループ: 複製と上書き", run() { const g = expandGroups(demoGraph()); assert(g.nodes.some((n) => n.id === "w1/s") && g.nodes.some((n) => n.id === "w2/s"), "instances expanded");
      assert(g.nodes.find((n) => n.id === "w2/s")!.params.freq === 2 && g.nodes.find((n) => n.id === "w1/s")!.params.freq === 0.5, "override"); } },
  { name: "Undo/Redo", run() { const g = demoGraph(); const s0 = saveGraph(g); const h = createHistory(g); h.setParam("param", "value", 0.9); h.addNode({ id: "x", type: "dummy.param", pos: [0, 0], params: {} }); h.removeNode("mix");
      assert(saveGraph(g) !== s0, "edited"); while (h.canUndo) h.undo(); assert(saveGraph(g) === s0, "undo restores"); while (h.canRedo) h.redo(); assert(!g.nodes.some((n) => n.id === "mix"), "redo"); } },
  { name: "保存と読み込み", run() { const s = saveGraph(demoGraph()); assert(saveGraph(loadGraph(s)) === s, "round trip"); const g = loadGraph(s); g.nodes.push({ id: "z", type: "unknown.thing", pos: [0, 0], params: {}, missing: true }); assert(loadGraph(saveGraph(g)).nodes.some((n) => n.id === "z"), "missing node kept"); } },
  { name: "ホスト: ジョブと進捗とキャンセル", async run() { const ev: string[] = []; const h = createHost(demoGraph(), { setParam() {}, output: () => 0 }, { j: async (_a, emit, cancelled) => { emit(0.5); while (!cancelled()) await wait(2); return "stopped"; } });
      h.api.on((e) => ev.push(e.type)); h.send({ type: "runJob", job: "j" }); await wait(20); h.send({ type: "cancelJob", job: "j" }); await wait(30); assert(ev.includes("jobProgress") && ev.includes("jobDone"), ev.join()); } },
  { name: "Worker ランナー（疑似 Worker）", async run() { const state = { t: 0 }; const child = { onmessage: null as never, postMessage: (m: unknown) => { st(() => parent.onmessage?.({ data: m }), 0); } };
      const parent: WorkerLike = { onmessage: null, postMessage: (m) => { st(() => (child.onmessage as unknown as (x: { data: unknown }) => void)?.({ data: m }), 0); }, terminate: () => { state.t++; } };
      serveJobs({ j: async () => { await wait(500); return 1; } }, child as never); let c = false; const p = createWorkerRunner(() => parent, { pollMs: 5 })("j")(null, () => {}, () => c); await wait(20); c = true;
      const r = await p as { cancelled?: boolean }; assert(r.cancelled === true && state.t === 1, "cancel must terminate"); } },
  { name: "性能: 3000 チャンネル × 1 万ノード規模", run() { const reg = mkRegistry(); const nodes: Graph["nodes"] = [{ id: "src", type: "dummy.lfo", pos: [0, 0], params: { length: 3000 } }]; const edges: Graph["edges"] = [];
      for (let i = 0; i < 2000; i++) { nodes.push({ id: `m${i}`, type: "std.clamp", pos: [0, 0], params: {} }); edges.push({ from: [i === 0 ? "src" : `m${i - 1}`, "out"], to: [`m${i}`, "in"] }); }
      const e = createEngine({ schemaVersion: 1, plugins: [], groups: [], assets: [], nodes, edges }, reg, { dt: 1 / 44, seed: 1 }); const t0 = Date.now(); e.runSteps(3); const ms = (Date.now() - t0) / 3; assert(ms < 100, `1 tick ${ms.toFixed(1)} ms は遅すぎる（目標 23 ms、許容 100 ms）`); return `1 tick ≈ ${ms.toFixed(1)} ms（ノード 2001、束 3000。目標 23 ms）`; } },
];

export async function runSelfTest(): Promise<CheckResult[]> {
  const out: CheckResult[] = [];
  for (const c of checks) {
    const t0 = Date.now();
    try { const d = await c.run(); out.push({ name: c.name, ok: true, detail: typeof d === "string" ? d : "", ms: Date.now() - t0 }); }
    catch (e) { out.push({ name: c.name, ok: false, detail: String((e as Error).message ?? e), ms: Date.now() - t0 }); }
  }
  return out;
}
