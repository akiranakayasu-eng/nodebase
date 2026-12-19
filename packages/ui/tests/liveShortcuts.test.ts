import { describe, it, expect } from "vitest";
import { registerLiveShortcuts, type KeyEvent } from "../src/liveShortcuts";

function bus() { let f: ((e: KeyEvent) => void) | null = null; return { addEventListener: (_t: string, g: (e: KeyEvent) => void) => { f = g; }, removeEventListener: () => { f = null; }, key: (e: KeyEvent) => f?.(e), on: () => !!f }; }

describe("registerLiveShortcuts", () => {
  it("Space = Go, Backspace = Back, B = Blackout; held keys and modifier keys are ignored", () => {
    const t = bus(), calls: string[] = [];
    registerLiveShortcuts({ target: t, enabled: () => true, go: () => calls.push("go"), back: () => calls.push("back"), blackout: () => calls.push("bo") });
    t.key({ key: " " }); t.key({ key: "Backspace" }); t.key({ key: "b" }); t.key({ key: "B" });
    t.key({ key: " ", repeat: true }); t.key({ key: "b", ctrlKey: true }); t.key({ key: "x" });
    expect(calls).toEqual(["go", "back", "bo", "bo"]);
  });
  it("does nothing while editing text or when not enabled; dispose removes the listener", () => {
    const t = bus(); let on = true, n = 0;
    const off = registerLiveShortcuts({ target: t, enabled: () => on, go: () => n++ });
    t.key({ key: " ", target: { tagName: "INPUT" } }); t.key({ key: " ", target: { tagName: "div", isContentEditable: true } }); expect(n).toBe(0);
    on = false; t.key({ key: " " }); expect(n).toBe(0);
    on = true; t.key({ key: " " }); expect(n).toBe(1);
    off(); expect(t.on()).toBe(false);
  });
});
