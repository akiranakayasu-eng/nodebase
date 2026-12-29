// Keep every panel area tall enough to use when the window is short. ui-core's own drag limits do not apply to a window resize (the ratios just scale), so an area could shrink to a few pixels.
// Pure: (layout tree, total height, minimum per panel kind) → the same tree with split ratios raised where an area is below its minimum. The user's own bigger sizes are never reduced below what they need.
// 窓が低いとき、各パネルの領域が使える高さを下回らないようにする。ui-core の下限は窓のリサイズには効かないため、割合だけ直す。
export interface LayoutNode { axis?: "v" | "h"; ratio?: number; a?: LayoutNode; b?: LayoutNode; tabs?: { kind: string }[]; collapsed?: boolean; [k: string]: unknown }

/** The smallest height (px) a subtree needs: an area = its tabs' minimum (never below `floor`); a header-only strip or a collapsed area asks for nothing (it has its own fixed size). */
export function minHeight(n: LayoutNode | undefined, minOf: (kind: string) => number, floor: number): number {
  if (!n) return 0;
  if (n.tabs) return n.collapsed || n.tabs.every((t) => t.kind === "header") ? 0 : Math.max(floor, ...n.tabs.map((t) => minOf(t.kind)));
  const a = minHeight(n.a, minOf, floor), b = minHeight(n.b, minOf, floor);
  return n.axis === "v" ? a + b : Math.max(a, b);
}
/** What a fit changed: split path ("" = root, then "a" / "b" per step) → the ratio before and the ratio it was raised to. Lets a later fit start from the arrangement the person made, not from an earlier fit. */
export type FitMemory = Map<string, { base: number; fitted: number }>;
const EPS = 1e-4;
const ratioOf = (n: LayoutNode): number => (typeof n.ratio === "number" ? n.ratio : 0.5);
/** The tree with every ratio a fit raised put back to what it was before. A ratio changed since by the person is theirs: it stays, and is forgotten by the memory. */
export function restoreFit<T extends { root?: LayoutNode }>(layout: T, mem: FitMemory): T {
  if (!layout?.root || !mem.size) return layout;
  let changed = false;
  const walk = (n: LayoutNode, path: string): LayoutNode => {
    if (!n.axis || !n.a || !n.b) return n;
    const m = mem.get(path); let r = n.ratio;
    if (m) { if (Math.abs(ratioOf(n) - m.fitted) < EPS) { r = m.base; changed = true; } else mem.delete(path); }
    const a = walk(n.a, path + "a"), b = walk(n.b, path + "b");
    return a === n.a && b === n.b && r === n.ratio ? n : { ...n, ratio: r, a, b };
  };
  const root = walk(layout.root, "");
  return changed ? { ...layout, root } : layout;
}
const isSplit = (n: LayoutNode | undefined): n is LayoutNode => !!(n?.axis && n.a && n.b);
const sameRatios = (x: LayoutNode | undefined, y: LayoutNode | undefined): boolean => !isSplit(x) || !isSplit(y) ? isSplit(x) === isSplit(y) : Math.abs(ratioOf(x) - ratioOf(y)) < 1e-6 && sameRatios(x.a, y.a) && sameRatios(x.b, y.b);
/** Raise split ratios so that no area is shorter than its minimum, given the total height `H` of the root. Returns the same object when nothing needs to change.
 *  With `mem`, a fit never sticks: ratios an earlier fit raised are put back first and the fit is made again from the person's own arrangement, so a window that starts small and is made bigger ends in the same arrangement as one that started big (rule STAB1). */
export function fitMinHeights<T extends { root?: LayoutNode }>(layout: T, H: number, minOf: (kind: string) => number, floor = 160, mem?: FitMemory): T {
  if (!layout?.root || !(H > 0)) return layout;
  const input = mem ? restoreFit(layout, mem) : layout;
  mem?.clear();
  let changed = false;
  const fit = (n: LayoutNode, h: number, path: string): LayoutNode => {
    if (!n.axis || !n.a || !n.b) return n;
    const r0 = ratioOf(n); let r = r0;
    if (n.axis === "v") {
      const ma = minHeight(n.a, minOf, floor), mb = minHeight(n.b, minOf, floor);
      if (ma + mb <= h) { if (r * h < ma - 1) r = ma / h; if ((1 - r) * h < mb - 1) r = 1 - mb / h; }
      else if (ma + mb > 0 && (r * h < ma * (h / (ma + mb)) - 1 || (1 - r) * h < mb * (h / (ma + mb)) - 1)) r = ma / (ma + mb); // cannot fit both: share the height in proportion to what each asks
    }
    if (mem && Math.abs(r - r0) >= 1e-6) mem.set(path, { base: r0, fitted: r });
    const ha = n.axis === "v" ? r * h : h, hb = n.axis === "v" ? (1 - r) * h : h;
    const a = fit(n.a, ha, path + "a"), b = fit(n.b, hb, path + "b");
    if (a === n.a && b === n.b && Math.abs(r - r0) < 1e-6) return n;
    changed = true; return { ...n, ratio: r, a, b };
  };
  const root = fit(input.root!, H, "");
  const res = changed ? { ...input, root } : input;
  return mem && sameRatios(res.root, layout.root) ? layout : res;
}
