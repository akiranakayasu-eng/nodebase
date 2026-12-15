import { describe, it, expect } from "vitest";
import { loadGraph, saveGraph, type PanelDef, type PanelApi } from "../../core/src";
import { kindOf, toUiCoreRegistry, toHostPanels, saveLayout, loadLayout, standardLayout } from "../src/bridge";

const log: string[] = [];
const mk = (id: string): PanelDef => ({ id, title: id.toUpperCase(), slot: "side", mount: (_c, api) => { log.push(`mount ${id} ${typeof api}`); return () => log.push(`dispose ${id}`); } });
const panels = new Map([["canvas", mk("canvas")], ["debug", mk("debug")]]);
const api = {} as PanelApi;

describe("bridge nodebase -> ui-core", () => {
  it("maps PanelDef to a registration (kind/title/regions) and lets the app override limits", () => {
    const reg = toUiCoreRegistry(panels, { canvas: { maxInstances: 2, minSize: { w: 300, h: 200 } } });
    expect(reg.map((r) => r.kind)).toEqual(["canvas", "debug"]);
    expect(reg[0]).toMatchObject({ title: "CANVAS", regions: ["body"], maxInstances: 2, minSize: { w: 300, h: 200 } });
    expect(reg[1].maxInstances).toBe(1);
  });
  it("mount/dispose order: the renderer disposes the old kind, then mounts the new one with its own api", () => {
    log.length = 0;
    const host = toHostPanels(panels, () => api);
    const d1 = host.get("canvas")!.mount({}, { kind: "canvas", area: "a" });
    d1(); const d2 = host.get("debug")!.mount({}, { kind: "debug", area: "a" }); d2();
    expect(log).toEqual(["mount canvas object", "dispose canvas", "mount debug object", "dispose debug"]);
  });
  it("layout is stored in app.<appId>.layout and survives save/load without nodebase reading it", () => {
    const g = loadGraph(JSON.stringify({ schemaVersion: 2, nodes: [], edges: [], app: { other: { keep: 1 } } }));
    const layout = { version: 2, root: { tabs: [{ id: "t1", kind: "canvas" }], active: 0, collapsed: false } };
    saveLayout(g, "lab", layout);
    const back = loadGraph(saveGraph(g));
    expect(loadLayout(back, "lab")).toEqual(layout); expect(back.app!.other).toEqual({ keep: 1 });
    saveLayout(back, "lab", { version: 2, root: { tabs: [{ id: "t2", kind: "debug" }], active: 0, collapsed: false } }); expect((back.app!.lab as any).layout.root.tabs[0].kind).toBe("debug");
  });
  it("standard layout follows the slots and has the shape ui-core requires (collapsed on every area)", () => {
    const m = new Map<string, PanelDef>([["canvas", mk("canvas")], ["debug", { ...mk("debug"), slot: "bottom" }], ["insp", mk("insp")]]);
    const l = standardLayout(m, "canvas") as any;
    expect(l.version).toBe(2); expect(l.root.axis).toBe("h"); expect(l.root.b.tabs).toEqual([{ id: "t-insp", kind: "insp" }]);
    expect(l.root.a.b.tabs).toEqual([{ id: "t-debug", kind: "debug" }]); expect(l.root.a.a).toEqual({ tabs: [{ id: "t-canvas", kind: "canvas" }], active: 0, collapsed: false });
    const areas = (n: any): any[] => (n.axis ? [...areas(n.a), ...areas(n.b)] : [n]); expect(areas(l.root).every((a) => typeof a.collapsed === "boolean")).toBe(true);
  });
  it("kinds follow ui-core's naming rule", () => {
    expect(kindOf("Testlab.SelfTest")).toBe("testlab.selftest"); expect(kindOf("Bad id!")).toBe("bad-id-");
    const reg = toUiCoreRegistry(new Map([["a.b", mk("a.b")]])); expect(reg[0].kind).toBe("a.b");
    expect(toHostPanels(new Map([["a.b", mk("a.b")]]), () => api).has("a.b")).toBe(true);
  });
  it("a PanelDef in the new shape (no slot) maps its own limits, icon and poll", () => {
    const d: PanelDef = { id: "scope", title: "Scope", icon: "wave", minSize: { w: 200, h: 90 }, maxInstances: null, minInstances: 0, poll: "has_graph", mount: () => () => {} };
    const r = toUiCoreRegistry(new Map([["scope", d]]))[0];
    expect(r).toMatchObject({ kind: "scope", icon: "wave", minSize: { w: 200, h: 90 }, maxInstances: null, poll: "has_graph" });
  });
  it("a plugin panel with slot \"panel\" is its own kind, one per kind by default, and is not part of the Inspector column", () => {
    const pv: PanelDef = { id: "preview", title: "Preview", slot: "panel", mount: () => () => {} };
    const m = new Map<string, PanelDef>([["canvas", mk("canvas")], ["preview", pv]]);
    const reg = toUiCoreRegistry(m);
    expect(reg.find((r) => r.kind === kindOf("preview"))).toMatchObject({ title: "Preview", maxInstances: 1, minInstances: 0 });
    expect(standardLayout(m, "canvas") && JSON.stringify(standardLayout(m, "canvas"))).not.toContain(kindOf("preview"));
  });
});
