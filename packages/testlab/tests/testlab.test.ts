import { describe, it, expect } from "vitest";
import { runSelfTest } from "../src";
describe("testlab", () => { it("all self-test checks pass", async () => { const r = await runSelfTest(); expect(r.filter((x) => !x.ok)).toEqual([]); expect(r.length).toBeGreaterThan(8); }); });
