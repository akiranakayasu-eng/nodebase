import { describe, expect, it } from "vitest";
import { isLive, registerLiveCheck } from "../src/closeGuard";

describe("close guard: is anything live", () => {
  it("is false with no checks, true while a check says so, false after it is removed", () => {
    expect(isLive()).toBe(false);
    let on = false; const off = registerLiveCheck(() => on);
    expect(isLive()).toBe(false); on = true; expect(isLive()).toBe(true); off(); expect(isLive()).toBe(false);
  });
  it("a check that throws counts as not live and does not hide another that says live", () => {
    const a = registerLiveCheck(() => { throw new Error("x"); }); const b = registerLiveCheck(() => true);
    expect(isLive()).toBe(true); b(); expect(isLive()).toBe(false); a();
  });
});
