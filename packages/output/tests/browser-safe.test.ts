import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { createSender } from "../src/index";

describe("output is browser-safe (an Electron renderer can import it)", () => {
  it("no src file except node.ts imports a node: module", () => {
    const dir = new URL("../src/", import.meta.url);
    for (const f of readdirSync(dir)) if (f.endsWith(".ts") && f !== "node.ts") expect(readFileSync(new URL(f, dir), "utf8"), f).not.toMatch(/from\s+["']node:/);
  });
  it("createSender needs a socket instead of reaching for node:dgram", () => {
    expect(() => createSender()).toThrow(/socket/);
  });
});
