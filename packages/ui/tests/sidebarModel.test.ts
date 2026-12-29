import { describe, it, expect } from "vitest";
import { clampSidebarWidth, foldPanel, pickTab, stepTab, readSidebar, writeSidebar, panelsOfTab, tabsOf, SIDEBAR_MIN, SIDEBAR_MAX, SIDEBAR_DEFAULT } from "../src/sidebarModel";

describe("sidebar model", () => {
  it("clamps the width and never exceeds the room of a narrow host", () => {
    expect(clampSidebarWidth(10)).toBe(SIDEBAR_MIN); expect(clampSidebarWidth(9999)).toBe(SIDEBAR_MAX); expect(clampSidebarWidth(NaN)).toBe(SIDEBAR_DEFAULT);
    expect(clampSidebarWidth(400, 300)).toBe(300); expect(clampSidebarWidth(400, 100)).toBe(SIDEBAR_MIN);
  });
  it("folds like Blender: click toggles, Ctrl-click on a folded panel opens it and folds the rest", () => {
    const all = ["a", "b", "c"];
    expect(foldPanel([], "a", all)).toEqual(["a"]); expect(foldPanel(["a"], "a", all)).toEqual([]);
    expect(foldPanel(["a"], "a", all, true).sort()).toEqual(["b", "c"]); expect(foldPanel([], "a", all, true)).toEqual(["a"]);
  });
  it("picks and steps tabs without wrapping", () => {
    expect(pickTab(["View", "Layers"], "Layers")).toBe("Layers"); expect(pickTab(["View"], "gone")).toBe("View"); expect(pickTab([], "x")).toBeNull();
    expect(stepTab(["a", "b", "c"], "b", 1)).toBe("c"); expect(stepTab(["a", "b", "c"], "c", 1)).toBe("c"); expect(stepTab(["a", "b", "c"], "a", -1)).toBe("a"); expect(stepTab(["a", "b"], null, 1)).toBe("b");
  });
  it("keeps and restores its state; bad text gives the defaults", () => {
    const s = { open: true, width: 333, tab: "Layers", folded: ["x"] }; expect(readSidebar(writeSidebar(s))).toEqual(s);
    expect(readSidebar("{oops")).toEqual({ open: false, width: SIDEBAR_DEFAULT, tab: null, folded: [] }); expect(readSidebar(null).open).toBe(false);
  });
  it("orders panels and tabs", () => {
    const ps = [{ id: "1", tab: "Layers", order: 5 }, { id: "2", tab: "View", order: 1 }, { id: "3", tab: "View" }, { id: "4", tab: "View", order: 1 }];
    expect(panelsOfTab(ps, "View").map((p) => p.id)).toEqual(["3", "2", "4"]); expect(tabsOf(ps)).toEqual(["View", "Layers"]);
  });
});
