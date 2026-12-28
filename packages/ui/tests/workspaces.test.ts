import { describe, it, expect, beforeEach } from "vitest";
const mem: Record<string, string> = {}; const events: string[] = [];
(globalThis as any).window = { localStorage: { getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => { mem[k] = v; } }, dispatchEvent: (e: any) => { events.push(`${e.type}:${e.detail?.id}${e.detail?.reset ? ":reset" : ""}`); return true; } };
(globalThis as any).CustomEvent = class { type: string; detail: any; constructor(t: string, i: any) { this.type = t; this.detail = i?.detail; } };
const W = await import("../src/workspaces");
const defs = [{ id: "a", ja: "あ", en: "A", areas: { main: ["canvas"] } }, { id: "b", ja: "い", en: "B", areas: { main: ["canvas"], bottom: ["scope"] } }];
describe("workspaces store", () => {
  beforeEach(() => { for (const k of Object.keys(mem)) delete mem[k]; events.length = 0; });
  it("defaults to the first mode and ignores unknown ids", () => { W.registerWorkspaces("t", defs); expect(W.activeWorkspace()).toBe("a"); W.selectWorkspace("zzz"); expect(W.activeWorkspace()).toBe("a"); });
  it("remembers the last mode and each mode's arrangement across a reload", () => {
    W.registerWorkspaces("t", defs); W.selectWorkspace("b"); W.rememberWorkspaceLayout({ v: 1 }); 
    W.registerWorkspaces("t", defs); expect(W.activeWorkspace()).toBe("b"); expect(W.storedWorkspaceLayout("b")).toEqual({ v: 1 }); expect(W.storedWorkspaceLayout("a")).toBeUndefined();
  });
  it("reset forgets only the current mode and tells the host", () => {
    W.registerWorkspaces("t", defs); W.rememberWorkspaceLayout({ v: 1 }, "a"); W.rememberWorkspaceLayout({ v: 2 }, "b"); W.resetWorkspace("a");
    expect(W.storedWorkspaceLayout("a")).toBeUndefined(); expect(W.storedWorkspaceLayout("b")).toEqual({ v: 2 }); expect(events).toContain("nodebase:workspace:a:reset");
  });
  it("drops stored layouts of modes that are no longer registered; bad storage never throws", () => {
    mem["nodebase.workspaces.t"] = JSON.stringify({ active: "gone", layouts: { gone: {}, a: { v: 3 } } }); W.registerWorkspaces("t", defs);
    expect(W.activeWorkspace()).toBe("a"); expect(W.storedWorkspaceLayout("gone")).toBeUndefined(); expect(W.storedWorkspaceLayout("a")).toEqual({ v: 3 });
    mem["nodebase.workspaces.t"] = "{not json"; expect(() => W.registerWorkspaces("t", defs)).not.toThrow();
  });
  it("a hidden mode can be selected but is a variant, not a choice of its own", () => {
    W.registerWorkspaces("t", [...defs, { id: "c", ja: "う", en: "C", hidden: true, areas: { main: ["canvas"] } }]); W.selectWorkspace("c");
    expect(W.activeWorkspace()).toBe("c"); expect(W.getWorkspaces().filter((d) => !d.hidden).map((d) => d.id)).toEqual(["a", "b"]);
  });
  it("a mode with variants opens the one used last, also after a reload; choosing by id is exact", () => {
    const list = [...defs, { id: "a2", ja: "あ 2", en: "A 2", hidden: true, variantOf: "a", areas: { main: ["canvas"] } }];
    W.registerWorkspaces("t", list); expect(W.lastOfMode("a")).toBe("a"); W.selectWorkspace("a2"); expect(W.modeOf(W.activeWorkspace())).toBe("a"); W.selectWorkspace("b");
    W.registerWorkspaces("t", list); expect(W.lastOfMode("a")).toBe("a2"); expect(W.lastOfMode("b")).toBe("b"); W.selectWorkspace("a"); expect(W.activeWorkspace()).toBe("a"); expect(W.lastOfMode("a")).toBe("a");
    W.selectWorkspace("a2"); W.registerWorkspaces("t", defs); expect(W.lastOfMode("a")).toBe("a");
  });
});
