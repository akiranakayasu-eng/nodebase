// @vitest-environment node
import { describe, it, expect } from "vitest";
import { Registry } from "../../core/src";
import { catalog, matches } from "../src/nodeCatalog";

describe("node display names", () => {
  it("a type with a label shows it in the Library list; the type id still finds it", () => {
    const r = new Registry(); const def = { type: "pattern.wave", inputs: () => [], outputs: () => [], params: [], label: { ja: "波", en: "Wave" } };
    r.registerNodeType(def as never); r.registerNodeType({ type: "pattern.other", inputs: () => [], outputs: () => [], params: [] } as never);
    const e = catalog({ nodes: [], edges: [], groups: [] } as never, r); const w = e.find((x) => x.type === "pattern.wave")!, o = e.find((x) => x.type === "pattern.other")!;
    expect(["Wave", "波"]).toContain(w.name); expect(o.name).toBe("other"); expect(matches(w, "pattern.wave")).toBe(true); expect(matches(w, w.name)).toBe(true);
  });
});
