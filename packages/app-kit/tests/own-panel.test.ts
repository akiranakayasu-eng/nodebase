import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import type { PanelDef } from "../../core/src";
import { toUiCoreRegistry, kindOf } from "../src/bridge";
import { standardFourPanel } from "../src/layout";
// @ts-expect-error plain ES module pinned from ui-core
import { loadCore } from "../vendor/ui-core/core.js";

const own: PanelDef = { id: "plug.view", title: "View", slot: "own", minSize: { w: 240, h: 160 }, mount: () => () => {} };
const base = (id: string): PanelDef => ({ id, title: id, slot: "side", mount: () => () => {} });
const panels = new Map<string, PanelDef>([...["library", "canvas", "inspector", "scope"].map((k): [string, PanelDef] => [k, base(k)]), ["plug.view", own]]);
const area = (kind: string) => ({ tabs: [{ id: `t-${kind}`, kind }], active: 0, collapsed: false });

describe("slot: own (an independent panel in the host layout)", () => {
  it("is registered as its own kind with one instance, like the four main parts", () => {
    const reg = toUiCoreRegistry(panels, { canvas: { minInstances: 1, maxInstances: 1 } });
    expect(reg.find((r) => r.kind === kindOf("plug.view"))).toMatchObject({ title: "View", maxInstances: 1, minSize: { w: 240, h: 160 } });
  });
  it("an arrangement with the own panel in its own area is kept by ui-core; a layout that names an unregistered kind still loads with the four main parts", async () => {
    const core = await loadCore(readFileSync(new URL("../vendor/ui-core/ui_core.wasm", import.meta.url)));
    const standard = { version: 2, root: { axis: "h", ratio: 0.7, a: standardFourPanel.root, b: area("plug.view") } };
    const kinds = (l: { layout: { root: unknown } }) => JSON.stringify(l.layout.root).match(/"kind":"[^"]+"/g)!.map((s) => s.slice(8, -1));
    const withOwn = core.loadLayout({ input: standard, registry: toUiCoreRegistry(panels, { canvas: { minInstances: 1, maxInstances: 1 } }), standard: standardFourPanel });
    expect(kinds(withOwn)).toContain("plug.view"); expect(new Set(kinds(withOwn)).size).toBe(kinds(withOwn).length); // each kind once
    const without = new Map(panels); without.delete("plug.view");
    const dropped = core.loadLayout({ input: standard, registry: toUiCoreRegistry(without, { canvas: { minInstances: 1, maxInstances: 1 } }), standard: standardFourPanel });
    expect(kinds(dropped)).toEqual(expect.arrayContaining(["library", "canvas", "inspector", "scope"]));
  });
});
