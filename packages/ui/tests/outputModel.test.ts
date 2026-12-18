import { describe, expect, it } from "vitest";
import { createOutputController } from "../src/outputModel";
import { registerStopHook, runStopHooks } from "../src/stopHooks";

const mk = () => { const sent: string[] = []; const c = createOutputController({ id: "o", ja: "o", en: "o", fields: [], zero: () => { sent.push("zero"); } }); c.target.setEnabled(true); c.target.setDryRun(false); return { c, sent }; };
describe("output: all-zero is held until released", () => {
  it("while held, every frame sends zero instead of the app's values (it used to flip back after one frame)", () => {
    const { c, sent } = mk(); c.frame(() => { sent.push("v"); }); c.target.zero(); expect(c.target.zeroLatched).toBe(true);
    for (let i = 0; i < 5; i++) c.frame(() => { sent.push("v"); }); expect(sent.filter((x) => x === "v").length).toBe(1); expect(sent.filter((x) => x === "zero").length).toBeGreaterThanOrEqual(5);
  });
  it("release lets the app's values through again", () => {
    const { c, sent } = mk(); c.target.zero(); c.target.releaseZero(); expect(c.target.zeroLatched).toBe(false); sent.length = 0; c.frame(() => { sent.push("v"); }); expect(sent).toEqual(["v"]);
  });
  it("in dry-run nothing is sent but the hold is still kept and frames are counted", () => {
    const { c, sent } = mk(); c.target.setDryRun(true); c.target.zero(); const n = sent.length; c.frame(() => { sent.push("v"); }); expect(sent.length).toBe(n); expect(c.target.zeroLatched).toBe(true); expect(c.target.stats.sent).toBe(1);
  });
});
describe("Stop all hooks", () => {
  it("run in order, one that throws does not stop the others, a registration can be removed", () => {
    const log: string[] = []; const off1 = registerStopHook(() => { log.push("a"); }); const off2 = registerStopHook(() => { throw new Error("x"); }); const off3 = registerStopHook(() => { log.push("c"); });
    const r = runStopHooks(); expect(log).toEqual(["a", "c"]); expect(r.ran).toBe(2); expect(r.errors.length).toBe(1);
    off1(); off2(); log.length = 0; runStopHooks(); expect(log).toEqual(["c"]); off3();
  });
});
