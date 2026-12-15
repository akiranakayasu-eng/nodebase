import { describe, it, expect } from "vitest";
import { Registry, resolvePlugins, dependentsOf, type Plugin } from "../src";

const mk = (id: string, extra: Partial<Plugin> = {}): Plugin => ({ id, version: "1.0.0", register(h) { h.registerNodeType({ type: `${id}.a`, ins: [], outs: [], params: [], compute: () => ({}) } as never); }, ...extra });
const std = mk("std", { required: true }), act = mk("act", { requires: ["std"] }), sample = mk("sample", { requires: ["act"] });
describe("plugin management", () => {
  it("skips plugins that are off and those whose requirements are off; required ones cannot be switched off", () => {
    const r = resolvePlugins([std, act, sample], ["act", "std"]);
    expect(r.load.map((p) => p.id)).toEqual(["std"]);
    expect(r.skipped.map((s) => [s.plugin.id, s.reason])).toEqual([["act", "off"], ["sample", "requires"]]);
    expect(r.skipped[1].missing).toEqual(["act"]);
  });
  it("lists what stops working when a plugin is switched off", () => { expect(dependentsOf([std, act, sample], "std").sort()).toEqual(["act", "sample"]); expect(dependentsOf([std, act, sample], "sample")).toEqual([]); });
  it("records what each plugin added, and the ones that are off", () => {
    const reg = new Registry(); reg.useAll([std, act, sample], ["act"]);
    expect(reg.plugins.get("std")).toMatchObject({ enabled: true, nodes: ["std.a"] });
    expect(reg.plugins.get("act")).toMatchObject({ enabled: false, reason: "off", nodes: [] });
    expect(reg.nodeTypes.has("act.a")).toBe(false);
  });
});
