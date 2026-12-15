import { describe, it, expect } from "vitest";
import { panelSettingDefs } from "../src/panelPrefs";

// REG1: everything a panel offers to switch has a group, a name, an icon and a description in both languages, and a unique key.
describe("panel settings registry (REG1)", () => {
  for (const panel of ["library", "scope", "inspector"]) {
    it(`${panel}: every setting is fully described and unique`, () => {
      const defs = panelSettingDefs(panel); expect(defs.length).toBeGreaterThan(0);
      expect(new Set(defs.map((d) => d.key)).size).toBe(defs.length);
      for (const d of defs) { expect(d.group[0] && d.group[1]).toBeTruthy(); expect(d.ja && d.en).toBeTruthy(); expect(d.icon).toBeTruthy(); expect(d.desc[0] && d.desc[1]).toBeTruthy(); }
    });
  }
});
