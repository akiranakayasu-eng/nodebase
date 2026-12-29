import { describe, expect, it } from "vitest";
import { sanitizeMenuModel } from "../src/menuModel";
describe("the OS-menu model the host accepts", () => {
  it("keeps the submenu name, so Help > Learn is nested", () => {
    const m = sanitizeMenuModel([{ id: "learn.1.a", menu: "Help", group: 0, submenu: "Learn: 1 Overview", label: "A", enabled: true, checked: false }, { id: "edit.undo", menu: "Edit", group: 0, label: "Undo", accelerator: "CmdOrCtrl+Z", enabled: false, checked: false }]);
    expect(m?.[0].submenu).toBe("Learn: 1 Overview");
    expect(m?.[1]).not.toHaveProperty("submenu");
    expect(m?.[1]).toMatchObject({ accelerator: "CmdOrCtrl+Z", enabled: false });
  });
  it("refuses a non-list or a huge list, and drops entries without id/menu/label", () => {
    expect(sanitizeMenuModel("x")).toBeNull(); expect(sanitizeMenuModel(new Array(401).fill({}))).toBeNull();
    expect(sanitizeMenuModel([{ id: "a" }, null, { id: "b", menu: "File", label: "B" }])).toHaveLength(1);
  });
});
