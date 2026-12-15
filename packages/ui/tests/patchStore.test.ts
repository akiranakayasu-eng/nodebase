import { describe, expect, it } from "vitest";
import { makePatch, parsePatch, splitNote, patchAsExample, missingTypes } from "../src/patchStore";

const g = { schemaVersion: 2, plugins: [], assets: [], groups: [{ id: "g1", nodes: [{ id: "i1", type: "x.a", pos: [0, 0], params: {} }, { id: "i2", type: "x.b", pos: [90, 0], params: {} }], edges: [{ from: ["i1", "out"], to: ["i2", "in"] }], inputs: [], outputs: [] }],
  nodes: [{ id: "n1", type: "x.a", pos: [0, 0], params: { v: 1 } }, { id: "n2", type: "x.b", pos: [90, 0], params: {} }, { id: "n3", type: "x.c", pos: [200, 0], params: {} }, { id: "grp1", type: "group:g1", pos: [0, 90], params: {} }],
  edges: [{ from: ["n1", "out"], to: ["n2", "in"] }, { from: ["n2", "out"], to: ["n3", "in"] }] } as never;

describe("my patches", () => {
  it("keeps the selected nodes and only the lines between them", () => { const p = makePatch(g, ["n1", "n2"], " Pair ", "two nodes #demo #demo")!; expect(p.name).toBe("Pair"); expect(p.nodes.length).toBe(2); expect(p.edges.length).toBe(1); expect(p.tags).toEqual(["demo"]); expect(p.description).toBe("two nodes"); });
  it("a single group saves what is inside it", () => { const p = makePatch(g, ["grp1"], "Inner", "")!; expect(p.nodes.map((n) => n.id)).toEqual(["i1", "i2"]); expect(p.edges.length).toBe(1); });
  it("needs a name and a selection", () => { expect(makePatch(g, ["n1"], "  ", "")).toBeNull(); expect(makePatch(g, [], "x", "")).toBeNull(); });
  it("round-trips through a file and refuses other JSON", () => { const p = makePatch(g, ["n1", "n2"], "Pair", "")!; expect(parsePatch(JSON.stringify(p))).toEqual(p); expect(() => parsePatch('{"schemaVersion":2,"nodes":[]}')).toThrow(); expect(() => parsePatch("nope")).toThrow(); });
  it("is added like a help example, and reports missing node types", () => { const p = makePatch(g, ["n1", "n2"], "Pair", "")!; expect(patchAsExample(p).nodes.length).toBe(2); expect(missingTypes(p, (t) => t === "x.a")).toEqual(["x.b"]); });
  it("splits tags from the note", () => { expect(splitNote("a  #t1 b #t2")).toEqual({ description: "a b", tags: ["t1", "t2"] }); });
});
