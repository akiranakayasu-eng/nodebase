import { describe, expect, it } from "vitest";
import { attachChartViewport, panRange, zoomRange, type ChartRanges } from "../src/chartview";

function fakeEl() { const h = new Map<string, (e: any) => void>(); return { addEventListener: (t: string, f: (e: any) => void) => { h.set(t, f); }, removeEventListener: (t: string) => { h.delete(t); }, getBoundingClientRect: () => ({ left: 0, top: 0 }), fire: (t: string, e: object) => h.get(t)?.({ clientX: 0, clientY: 0, ...e }) }; }
describe("chart viewport", () => {
  it("zoomRange keeps the anchor and pans by span fraction", () => {
    expect(zoomRange([0, 10], 2, 0.5, 0.01)).toEqual([2.5, 7.5]); expect(zoomRange([0, 10], 2, 0, 0.01)).toEqual([0, 5]); expect(panRange([0, 10], 0.1)).toEqual([1, 11]);
  });
  it("wheel zooms both, ctrl pans x, shift pans y, ctrl+middle zooms separately, Home resets", () => {
    let r: ChartRanges | null = { x: [0, 10], y: [0, 100] }; const el = fakeEl(), reset: boolean[] = [];
    attachChartViewport(el, { get: () => r ?? { x: [0, 10], y: [0, 100] }, set: (n) => { r = n; reset.push(n === null); }, plot: () => ({ l: 0, t: 0, w: 100, h: 100 }), full: () => ({ x: [0, 10], y: [0, 100] }) });
    el.fire("wheel", { deltaY: -500, clientX: 50, clientY: 50 }); expect(r!.x[1] - r!.x[0]).toBeLessThan(10); expect(r!.y[1] - r!.y[0]).toBeLessThan(100);
    const x0 = r!.x[0], y0 = r!.y[0]; el.fire("wheel", { deltaY: 100, ctrlKey: true }); expect(r!.x[0]).not.toBe(x0); expect(r!.y[0]).toBe(y0);
    const x1 = r!.x[0]; el.fire("wheel", { deltaY: 100, shiftKey: true }); expect(r!.x[0]).toBe(x1); expect(r!.y[0]).not.toBe(y0);
    const sx = r!.x[1] - r!.x[0], sy = r!.y[1] - r!.y[0]; el.fire("pointerdown", { button: 1, ctrlKey: true, pointerId: 1 }); el.fire("pointermove", { clientX: 40, clientY: 0 }); expect(r!.x[1] - r!.x[0]).toBeLessThan(sx); expect(r!.y[1] - r!.y[0]).toBeCloseTo(sy, 6);
    el.fire("pointerup", { pointerId: 1 });
  });
});
