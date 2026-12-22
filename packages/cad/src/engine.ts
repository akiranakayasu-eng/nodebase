// Who evaluates a recipe. The Mac app bundles a helper program (Open CASCADE) run by the app's main process; the page talks to it
// through the shell's IO bridge. The browser version has no helper: it can only show meshes already made (a cache), view-only.
import { type CadRecipe, recipeHash, validateRecipe } from "./recipe";
import { type CadMesh, f32FromBase64, u32FromBase64 } from "./mesh";

export interface CadPart extends CadMesh { valid: boolean; solids: number; volume: number; log: string[] }
export interface CadResult { hash: string; parts: Record<string, CadPart>; step: Record<string, Uint8Array>; ms: number }
export interface EvalOptions { /** output names to also write as STEP */ step?: string[]; /** log validity and volume after every node (debugging) */ trace?: boolean }

export interface CadEngine {
  readonly kind: "native" | "cache";
  /** false in the browser version: shapes can be shown but not changed */
  readonly canEvaluate: boolean;
  evaluate(recipe: CadRecipe, opt?: EvalOptions): Promise<CadResult>;
  version(): Promise<{ helper: string; occt: string } | null>;
}

export class CadUnavailable extends Error { constructor(msg = "CAD editing needs the desktop app (the browser version only shows shapes)") { super(msg); this.name = "CadUnavailable"; } }

/** The helper's answer (one JSON line) → CadResult. Shared by every transport. */
export function decodeAnswer(hash: string, a: Record<string, unknown>): CadResult {
  if (!a.ok) throw new Error(String(a.error ?? "CAD helper failed"));
  const parts: Record<string, CadPart> = {};
  for (const [name, p] of Object.entries((a.parts ?? {}) as Record<string, Record<string, unknown>>)) {
    parts[name] = { positions: f32FromBase64(String(p.positions)), indices: u32FromBase64(String(p.indices)), valid: !!p.valid, solids: Number(p.solids), volume: Number(p.volume), log: (p.log as string[]) ?? [] };
  }
  const step: Record<string, Uint8Array> = {};
  for (const [name, b] of Object.entries((a.step ?? {}) as Record<string, string>)) { const s = atobBytes(b); step[name] = s; }
  return { hash, parts, step, ms: Number(a.ms ?? 0) };
}
function atobBytes(b: string): Uint8Array { const s = (globalThis as { atob?: (x: string) => string }).atob; if (s) { const t = s(b); const u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return u; } throw new Error("no atob"); }

/** A line transport: send one request object, get its answer object back (matched by id). */
export type Transport = (req: Record<string, unknown>) => Promise<Record<string, unknown>>;

/** Engine over any transport (the IO bridge in the page, or stdio in the main process). Results are cached by recipe hash. */
export function transportEngine(send: Transport, cacheSize = 32): CadEngine {
  const cache = new Map<string, CadResult>();
  return {
    kind: "native", canEvaluate: true,
    async evaluate(recipe, opt = {}) {
      const bad = validateRecipe(recipe); if (bad.length) throw new Error(`recipe: ${bad.join("; ")}`);
      const hash = recipeHash(recipe); const k = `${hash}|${(opt.step ?? []).join(",")}|${opt.trace ? 1 : 0}`; const hit = cache.get(k); if (hit) return hit;
      const r = decodeAnswer(hash, await send({ recipe, step: opt.step ?? [], trace: !!opt.trace }));
      cache.set(k, r); if (cache.size > cacheSize) cache.delete(cache.keys().next().value as string); return r;
    },
    async version() { const a = await send({ cmd: "version" }); return a.ok ? { helper: String(a.helper), occt: String(a.occt) } : null; },
  };
}

/** The page side in the desktop app: requests go through the shell's `nodebaseIO` bridge to the main-process handler (see ./node). */
export const IO_REQUEST = "nodebase.cad.request", IO_ANSWER = "nodebase.cad.answer";
interface IoBridge { send(id: string, payload: unknown): void; on(id: string, cb: (payload: unknown) => void): () => void }
export function bridgeEngine(io: IoBridge, timeoutMs = 120_000): CadEngine {
  let n = 0; const wait = new Map<number, (a: Record<string, unknown>) => void>();
  io.on(IO_ANSWER, (p) => { const a = p as Record<string, unknown>; const f = wait.get(Number(a.id)); if (f) { wait.delete(Number(a.id)); f(a); } });
  return transportEngine((req) => new Promise((res) => { const id = ++n; const t = setTimeout(() => { wait.delete(id); res({ id, ok: false, error: "CAD helper timed out" }); }, timeoutMs);
    wait.set(id, (a) => { clearTimeout(t); res(a); }); io.send(IO_REQUEST, { ...req, id }); }));
}

/** View-only engine (browser version): answers only from meshes made earlier, looked up by recipe hash. */
export function cacheEngine(lookup: (hash: string) => CadResult | undefined | Promise<CadResult | undefined>): CadEngine {
  return {
    kind: "cache", canEvaluate: false,
    async evaluate(recipe) { const r = await lookup(recipeHash(recipe)); if (!r) throw new CadUnavailable(); return r; },
    async version() { return null; },
  };
}

/** The engine for this page: the desktop app's bridge when it is there, else the view-only cache. */
export function pickEngine(lookup: (hash: string) => CadResult | undefined | Promise<CadResult | undefined> = () => undefined): CadEngine {
  const io = (globalThis as { nodebaseIO?: IoBridge }).nodebaseIO; return io ? bridgeEngine(io) : cacheEngine(lookup);
}
