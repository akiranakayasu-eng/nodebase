import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";

// rig.ts (and stage / stageScene) must stay readable without the GDTF package and its dependencies (fflate…): follow every import and check.
function deps(entry: string, seen = new Set<string>()): Set<string> {
  const f = [entry, entry + ".ts"].find((x) => existsSync(x) && x.endsWith(".ts")) ?? entry + "/index.ts"; if (seen.has(f)) return seen; seen.add(f);
  for (const m of readFileSync(f, "utf8").matchAll(/(?:import|export)[^;]*?from\s+"(\.[^"]+)"/g)) deps(resolve(dirname(f), m[1]), seen);
  return seen;
}
describe("rig has no GDTF dependency", () => {
  it("rig.ts, stage.ts and stageScene.ts reach no gdtf file", () => {
    for (const e of ["rig", "stage", "stageScene"]) { const all = [...deps(resolve(__dirname, "../src", e))]; expect(all.filter((x) => x.includes("/gdtf/") || x.endsWith("beam.ts"))).toEqual([]); }
  });
});
