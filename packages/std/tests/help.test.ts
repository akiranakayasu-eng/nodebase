import { describe, expect, it } from "vitest";
import { Registry, checkHelp } from "../../core/src";
import { stdPlugin } from "../src";

describe("node help examples", () => {
  const reg = new Registry(); reg.use(stdPlugin);
  it("every standard example loads and its lines can connect", () => { expect(checkHelp(reg)).toEqual([]); });
  it("the standard nodes have help", () => { for (const t of ["std.const", "std.add", "std.mul", "std.sine", "std.mix", "std.clamp", "std.noise", "std.delay", "std.reroute"]) expect(reg.nodeTypes.get(t)?.help?.summary, t).toBeTruthy(); });
  it("catches a broken example", () => {
    const r = new Registry(); r.use(stdPlugin); const d = r.nodeTypes.get("std.add")!;
    d.help = { summary: "x", examples: [{ title: "bad", nodes: [{ id: "a", type: "std.add", pos: [0, 0] }], edges: [{ from: ["a", "nope"], to: ["a", "b"] }] }] };
    expect(checkHelp(r).length).toBeGreaterThan(0);
  });
});
