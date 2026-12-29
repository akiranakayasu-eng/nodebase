import { describe, it, expect } from "vitest";
import { fitMinHeights, minHeight, restoreFit, type FitMemory, type LayoutNode } from "../src/layoutMin";
const area = (...k: string[]): LayoutNode => ({ tabs: k.map((kind) => ({ kind })) });
const minOf = (k: string) => ({ canvas: 200, scope: 150, inspector: 120, library: 120 } as Record<string, number>)[k] ?? 120;
// header over (canvas over the tab area), like an app with a bottom tab row
const mk = (r: number): { root: LayoutNode } => ({ root: { axis: "v", ratio: 0.08, a: area("header"), b: { axis: "v", ratio: r, a: area("canvas"), b: area("scope", "swarm") } } });
const heightsOf = (l: { root: LayoutNode }, H: number) => { const rt = l.root, h1 = rt.ratio! * H, rest = H - h1, c = rt.b!; return { canvas: c.ratio! * rest, tabs: (1 - c.ratio!) * rest }; };
describe("fitMinHeights", () => {
  it("raises the bottom area when a short window squeezed it to nothing", () => { const l = fitMinHeights(mk(0.99), 800, minOf); expect(heightsOf(l, 800).tabs).toBeGreaterThanOrEqual(159); });
  it("leaves a layout alone (same object) when every area is big enough", () => { const l = mk(0.6); expect(fitMinHeights(l, 1050, minOf)).toBe(l); });
  it("never shrinks the user's larger choice below nothing else needs: a big bottom area stays big", () => { const l = fitMinHeights(mk(0.3), 1000, minOf); expect(heightsOf(l, 1000).tabs).toBeGreaterThan(500); });
  it("raises the canvas too when the bottom area was dragged huge", () => { const l = fitMinHeights(mk(0.02), 800, minOf); expect(heightsOf(l, 800).canvas).toBeGreaterThanOrEqual(159); });
  it("a header-only strip asks for nothing and keeps its ratio", () => { const l = fitMinHeights(mk(0.99), 800, minOf); expect(l.root.ratio).toBe(0.08); expect(minHeight(area("header"), minOf, 160)).toBe(0); });
  it("when the window cannot fit both, they share in proportion", () => { const l = fitMinHeights(mk(0.99), 250, minOf); const h = heightsOf(l, 250); expect(h.tabs).toBeGreaterThan(40); expect(h.canvas).toBeGreaterThan(40); });
  it("a side-by-side split passes the full height to both sides", () => { const l = { root: { axis: "h", ratio: 0.5, a: area("library"), b: { axis: "v", ratio: 0.99, a: area("canvas"), b: area("scope") } } as LayoutNode }; const o = fitMinHeights(l, 700, minOf); const b = o.root.b!; expect((1 - b.ratio!) * 700).toBeGreaterThanOrEqual(159); });
});

// A fit to a small window must not stick: the same arrangement ends the same whichever size the window started at (rule STAB1).
describe("fitMinHeights with a memory", () => {
  const tabsOf = (l: { root: LayoutNode }) => l.root.b!.ratio!;
  it("a window that starts small and grows ends in the arrangement of one that started big", () => {
    const mem: FitMemory = new Map(); const base = mk(0.72);
    const small = fitMinHeights(base, 560, minOf, 160, mem); expect(tabsOf(small)).toBeLessThan(0.72); // the tab area was squeezed: its share was raised, so the canvas share fell
    const big = fitMinHeights(small, 1050, minOf, 160, mem); expect(tabsOf(big)).toBeCloseTo(0.72, 6);
    expect(fitMinHeights(base, 1050, minOf, 160, new Map())).toBe(base);
  });
  it("without a memory the raised ratio sticks (the old behaviour)", () => { const small = fitMinHeights(mk(0.72), 560, minOf); expect(tabsOf(fitMinHeights(small, 1050, minOf))).toBe(tabsOf(small)); });
  it("returns the very same object when the fit changes nothing", () => { const mem: FitMemory = new Map(); const small = fitMinHeights(mk(0.72), 560, minOf, 160, mem); expect(fitMinHeights(small, 560, minOf, 160, mem)).toBe(small); });
  it("a ratio the person set after a fit is theirs: it is kept, not put back", () => {
    const mem: FitMemory = new Map(); const small = fitMinHeights(mk(0.72), 560, minOf, 160, mem);
    const dragged = { ...small, root: { ...small.root, b: { ...small.root.b!, ratio: 0.5 } } };
    expect(tabsOf(fitMinHeights(dragged, 1050, minOf, 160, mem))).toBe(0.5);
  });
  it("restoreFit gives the arrangement to save: raised ratios back, the rest as is", () => {
    const mem: FitMemory = new Map(); const base = mk(0.72); const small = fitMinHeights(base, 560, minOf, 160, mem);
    expect(tabsOf(restoreFit(small, mem))).toBeCloseTo(0.72, 6); expect(mem.size).toBe(1); // still remembered: the window is still small
    expect(restoreFit(base, new Map())).toBe(base);
  });
});
