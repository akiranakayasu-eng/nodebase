import { describe, it, expect } from "vitest";
(globalThis as any).window = (globalThis as any).window ?? {};
const H = await import("../src/hints");
describe("hint bar store", () => {
  it("keeps owners apart, in the order they first set hints", () => {
    H.setHints([{ keys: "Drag", ja: "回す", en: "Turn" }], "view"); H.setHints([{ ja: "えらぶ", en: "Pick" }], "panel");
    expect(H.currentHints().map((h) => h.en)).toEqual(["Turn", "Pick"]);
    H.setHints([{ ja: "置く", en: "Place" }], "view"); expect(H.currentHints().map((h) => h.en)).toEqual(["Place", "Pick"]);
    H.clearHints("view"); expect(H.currentHints().map((h) => h.en)).toEqual(["Pick"]); H.clearHints("panel"); expect(H.currentHints()).toEqual([]);
  });
  it("drops entries without words and never throws on bad input", () => {
    H.setHints([{ ja: "", en: "" }, null as never, { en: "Only English" } as never], "x"); expect(H.currentHints()).toEqual([{ ja: "Only English", en: "Only English" }]);
    H.setHints("nope" as never, "x"); expect(H.currentHints()).toEqual([]); H.clearHints("x");
  });
  it("is reachable by plugins without an import", () => { expect(typeof (globalThis as any).window.nodebaseHints.set).toBe("function"); });
});
