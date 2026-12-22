// The CAD recipe (format nodebase.cad/1): a list of named nodes, each an operation on other nodes, and the outputs to mesh.
// It is plain JSON, so an app can store it (or the parameters it was made from) in its own `app.<appId>` field, hash it for a
// cache, and send it to the helper program. The base knows only geometry, never what the shape is for.
export type V3 = readonly [number, number, number];

export type CadOp =
  | { op: "loft"; sections: V3[][]; ruled?: boolean }                      // closed spline through each section's points, lofted into a solid
  | { op: "sphere"; center: V3; r: number }
  | { op: "cylinder"; base: V3; dir: V3; r: number; h: number }
  | { op: "halfspace"; point: V3; normal: V3; size?: number }               // keeps (X - point) . normal <= 0; a box `size` mm across
  | { op: "union" | "cut" | "intersect"; a: string; b: string | string[]; clean?: boolean; repair?: boolean }
  | { op: "filletNear"; of: string; center: V3; reach?: number; skipInside?: number; radii?: number[]; minAngleDeg?: number; volumeTol?: number; timeoutSec?: number; maxSingle?: number }
  | { op: "repair"; of: string }
  | { op: "ref"; of: string };

export interface CadRecipe {
  format: "nodebase.cad/1";
  units?: "mm";
  nodes: Record<string, CadOp>;
  /** output name → node id; each output becomes one mesh (and, on request, one STEP file) */
  outputs: Record<string, string>;
  mesh?: { linear?: number; angular?: number };
}

export const RECIPE_FORMAT = "nodebase.cad/1" as const;

/** Builds a recipe node by node; ids are made unique with a counter when not given. */
export class RecipeBuilder {
  private nodes: Record<string, CadOp> = {}; private outs: Record<string, string> = {}; private n = 0;
  constructor(private mesh?: CadRecipe["mesh"]) {}
  add(op: CadOp, id?: string): string { const k = id ?? `n${this.n++}`; if (this.nodes[k]) throw new Error(`duplicate node id ${k}`); this.nodes[k] = op; return k; }
  loft(sections: V3[][], id?: string) { return this.add({ op: "loft", sections }, id); }
  sphere(center: V3, r: number, id?: string) { return this.add({ op: "sphere", center, r }, id); }
  cylinder(base: V3, dir: V3, r: number, h: number, id?: string) { return this.add({ op: "cylinder", base, dir, r, h }, id); }
  halfspace(point: V3, normal: V3, id?: string) { return this.add({ op: "halfspace", point, normal }, id); }
  union(a: string, b: string | string[], id?: string) { return this.add({ op: "union", a, b }, id); }
  cut(a: string, b: string | string[], id?: string) { return this.add({ op: "cut", a, b }, id); }
  intersect(a: string, b: string | string[], id?: string) { return this.add({ op: "intersect", a, b }, id); }
  filletNear(of: string, center: V3, o: Omit<Extract<CadOp, { op: "filletNear" }>, "op" | "of" | "center"> = {}, id?: string) { return this.add({ op: "filletNear", of, center, ...o }, id); }
  output(name: string, node: string) { this.outs[name] = node; return this; }
  build(): CadRecipe { return { format: RECIPE_FORMAT, units: "mm", nodes: { ...this.nodes }, outputs: { ...this.outs }, ...(this.mesh ? { mesh: this.mesh } : {}) }; }
}

/** Checks references and shapes; returns the problems (empty when fine). */
export function validateRecipe(r: CadRecipe): string[] {
  const bad: string[] = []; if (r.format !== RECIPE_FORMAT) bad.push(`format must be ${RECIPE_FORMAT}`);
  const has = (id: string) => Object.prototype.hasOwnProperty.call(r.nodes, id);
  const v3 = (v: unknown) => Array.isArray(v) && v.length === 3 && v.every((x) => Number.isFinite(x));
  for (const [id, op] of Object.entries(r.nodes)) {
    const refs: string[] = "of" in op ? [op.of] : "a" in op ? [op.a, ...(Array.isArray(op.b) ? op.b : [op.b])] : [];
    for (const x of refs) if (!has(x)) bad.push(`${id}: no node ${x}`);
    if (op.op === "loft") { if (op.sections.length < 2) bad.push(`${id}: a loft needs 2 sections or more`); op.sections.forEach((s, i) => { if (s.length < 3 || !s.every(v3)) bad.push(`${id}: section ${i} needs 3 points or more`); }); }
    if ((op.op === "sphere" || op.op === "cylinder") && !(op.r > 0)) bad.push(`${id}: radius must be > 0`);
    if (op.op === "halfspace" && (!v3(op.point) || !v3(op.normal))) bad.push(`${id}: point and normal must be 3 numbers`);
  }
  for (const [name, id] of Object.entries(r.outputs)) if (!has(id)) bad.push(`output ${name}: no node ${id}`);
  // cycles
  const state = new Map<string, number>();
  const visit = (id: string): boolean => { const s = state.get(id); if (s === 1) return false; if (s === 2 || !has(id)) return true; state.set(id, 1);
    const op = r.nodes[id]; const refs: string[] = "of" in op ? [op.of] : "a" in op ? [op.a, ...(Array.isArray(op.b) ? op.b : [op.b])] : [];
    for (const x of refs) if (!visit(x)) return false; state.set(id, 2); return true; };
  for (const id of Object.keys(r.nodes)) if (!visit(id)) { bad.push(`cycle through ${id}`); break; }
  return bad;
}

/** Stable JSON (keys sorted) and its FNV-1a 64-bit hash, hex; numbers rounded to 1e-6 so tiny float noise does not miss a cache. */
export function canonicalJson(v: unknown): string {
  if (typeof v === "number") return Number.isFinite(v) ? String(Math.round(v * 1e6) / 1e6) : "null";
  if (Array.isArray(v)) return `[${v.map(canonicalJson).join(",")}]`;
  if (v && typeof v === "object") return `{${Object.keys(v).sort().filter((k) => (v as Record<string, unknown>)[k] !== undefined).map((k) => `${JSON.stringify(k)}:${canonicalJson((v as Record<string, unknown>)[k])}`).join(",")}}`;
  return JSON.stringify(v);
}
export function recipeHash(r: CadRecipe): string {
  const s = canonicalJson(r); let h = 0xcbf29ce484222325n; const p = 0x100000001b3n, m = (1n << 64n) - 1n;
  for (let i = 0; i < s.length; i++) { h ^= BigInt(s.charCodeAt(i)); h = (h * p) & m; }
  return h.toString(16).padStart(16, "0");
}
