import { describe, it, expect } from "vitest";
import { Registry } from "../../core/src";
import { familyId, familyLook } from "../src/nodeFamily";

const def = (type: string, extra: object = {}) => ({ type, inputs: () => [], outputs: () => [], params: [], evaluate: () => {}, ...extra });
describe("node families", () => {
  it("uses family, else the first part of the category, else the part of the type before the dot", () => {
    expect(familyId(def("x.a", { family: "Time" }) as never, "x.a")).toBe("time");
    expect(familyId(def("x.a", { category: "Signal/Generators" }) as never, "x.a")).toBe("signal");
    expect(familyId(def("math.add") as never, "math.add")).toBe("math");
    expect(familyId(undefined, "group:g1")).toBe("group");
  });
  it("the app can name, colour and give an icon; otherwise a stable palette colour and the first letter", () => {
    const r = new Registry();
    r.registerNodeType(def("a.one") as never); r.registerNodeType(def("b.two") as never);
    r.registerFamily({ id: "b", name: "Beta", icon: "β", color: "#123456" });
    expect(familyLook(r, "b")).toEqual({ id: "b", name: "Beta", icon: "β", color: "#123456" });
    const a = familyLook(r, "a"); expect(a.icon).toBe("A"); expect(a.color).toMatch(/^#/);
    expect(familyLook(r, "a").color).toBe(a.color);
  });
  it("a group has its own look", () => { expect(familyLook(new Registry(), "group").icon).toBe("⊞"); });
});
