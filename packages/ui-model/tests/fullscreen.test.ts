import { describe, it, expect } from "vitest";
import { attachFullscreen, activeFullscreen, attachView3D, type FullscreenContainer, type FullscreenDoc, type ViewElement } from "../src/index";

type Ev = (e: never) => void;
const mk = () => {
  const ls = new Map<string, Ev[]>(); const inserted: unknown[] = []; let removed = 0;
  const doc: FullscreenDoc & { fullscreenElement: unknown; fire(t: string, e?: object): void } = {
    fullscreenElement: null, fullscreenEnabled: true,
    createElement: () => ({ style: {}, setAttribute() {}, remove() { removed++; } }),
    exitFullscreen() { doc.fullscreenElement = null; doc.fire("fullscreenchange"); },
    addEventListener: (t, f) => { ls.set(t, [...(ls.get(t) ?? []), f as Ev]); }, removeEventListener: (t, f) => { ls.set(t, (ls.get(t) ?? []).filter((x) => x !== (f as Ev))); },
    fire(t, e = {}) { (ls.get(t) ?? []).forEach((f) => f(e as never)); },
  };
  const el: FullscreenContainer & { fire(t: string): void } = { style: {}, ownerDocument: doc, parentNode: { insertBefore: (n) => { inserted.push(n); } }, getBoundingClientRect: () => ({ width: 400, height: 300 }),
    requestFullscreen() { doc.fullscreenElement = el; doc.fire("fullscreenchange"); },
    addEventListener: (t, f) => { ls.set("el:" + t, [...(ls.get("el:" + t) ?? []), f as Ev]); }, removeEventListener() {}, fire(t) { (ls.get("el:" + t) ?? []).forEach((f) => f(undefined as never)); } };
  return { doc, el, inserted, removed: () => removed };
};

describe("full screen of a 3D view", () => {
  it("enters and leaves, keeps its place with a placeholder of the same size, and reports changes", () => {
    const { doc, el, inserted, removed } = mk(), seen: boolean[] = []; const c = attachFullscreen(el, { onChange: (on) => seen.push(on) });
    expect(c.supported()).toBe(true); c.toggle(); expect(c.on()).toBe(true); expect(inserted.length).toBe(1); expect((inserted[0] as { style: Record<string, string> }).style.width).toBe("400px"); expect(el.style.background).toBe("var(--nb-bg, #000)");
    c.toggle(); expect(c.on()).toBe(false); expect(seen).toEqual([true, false]); expect(removed()).toBe(1); expect(el.style.background).toBe(""); expect(doc.fullscreenElement).toBe(null);
    c.dispose();
  });
  it("the F key toggles it while the pointer is over the view (not in a text field); Esc is the platform's", () => {
    const { doc, el } = mk(); const c = attachFullscreen(el);
    doc.fire("keydown", { key: "f" }); expect(c.on()).toBe(false); // pointer not over it
    el.fire("pointerenter"); doc.fire("keydown", { key: "f", target: { tagName: "INPUT" } }); expect(c.on()).toBe(false);
    doc.fire("keydown", { key: "F" }); expect(c.on()).toBe(true); doc.fire("keydown", { key: "f", ctrlKey: true }); expect(c.on()).toBe(true);
    expect(activeFullscreen()).toBe(c); c.exit(); expect(c.on()).toBe(false); c.dispose(); expect(activeFullscreen()).toBe(null);
  });
  it("a platform without the API is reported unsupported and nothing breaks", () => {
    const { el } = mk(); (el as { requestFullscreen?: unknown }).requestFullscreen = undefined; const c = attachFullscreen(el); expect(c.supported()).toBe(false); c.toggle(); expect(c.on()).toBe(false); c.dispose();
  });
  it("Shift + double-click on the picture toggles it through attachView3D; a plain double-click is still Home", () => {
    const hs = new Map<string, (e: { shiftKey?: boolean; pointerId: number; clientX: number; clientY: number }) => void>(); let home = 0, fs = 0;
    const view: ViewElement = { addEventListener: (t, f) => { hs.set(t, f as never); } };
    attachView3D(view, { base: () => null, size: () => 300, onHome: () => home++, fullscreen: { toggle: () => fs++ } });
    hs.get("dblclick")!({ pointerId: 1, clientX: 0, clientY: 0 }); expect([home, fs]).toEqual([1, 0]); hs.get("dblclick")!({ shiftKey: true, pointerId: 1, clientX: 0, clientY: 0 }); expect([home, fs]).toEqual([1, 1]);
  });
});
