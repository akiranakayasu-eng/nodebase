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
/** Raise split ratios so that no area is shorter than its minimum, given the total height `H` of the root. Returns the same object when nothing needs to change. */
export function fitMinHeights<T extends { root?: LayoutNode }>(layout: T, H: number, minOf: (kind: string) => number, floor = 160): T {
  if (!layout?.root || !(H > 0)) return layout;
  let changed = false;
  const fit = (n: LayoutNode, h: number): LayoutNode => {
    if (!n.axis || !n.a || !n.b) return n;
    let r = typeof n.ratio === "number" ? n.ratio : 0.5;
    if (n.axis === "v") {
      const ma = minHeight(n.a, minOf, floor), mb = minHeight(n.b, minOf, floor);
      if (ma + mb <= h) { if (r * h < ma - 1) r = ma / h; if ((1 - r) * h < mb - 1) r = 1 - mb / h; }
      else if (ma + mb > 0 && (r * h < ma * (h / (ma + mb)) - 1 || (1 - r) * h < mb * (h / (ma + mb)) - 1)) r = ma / (ma + mb); // cannot fit both: share the height in proportion to what each asks
    }
    const ha = n.axis === "v" ? r * h : h, hb = n.axis === "v" ? (1 - r) * h : h;
    const a = fit(n.a, ha), b = fit(n.b, hb);
    if (a === n.a && b === n.b && Math.abs(r - (n.ratio ?? 0.5)) < 1e-6) return n;
    changed = true; return { ...n, ratio: r, a, b };
  };
  const root = fit(layout.root, H);
  return changed ? { ...layout, root } : layout;
}
