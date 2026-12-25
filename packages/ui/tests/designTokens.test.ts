import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { themes } from "../src/theme";
// @ts-expect-error the generator is a plain .mjs tool without types
import { renderDoc, parseUiCore } from "../../../tools/gen-design-tokens.mjs";

const doc = readFileSync(new URL("../../../docs/design-tokens.md", import.meta.url), "utf8");

describe("docs/design-tokens.md", () => {
  it("is up to date with theme.ts and ui-core (run `npm run tokens:doc` when this fails)", async () => {
    expect(doc).toBe(await renderDoc());
  });
  it("lists every key of themes", () => {
    for (const k of Object.keys(themes.light)) expect(doc).toContain("`" + k + "`");
  });
  it("lists every --uw-* variable of ui-core's first :root block", () => {
    const css = readFileSync(new URL("../../app-kit/vendor/ui-core/ui-web.css", import.meta.url), "utf8");
    const rows = parseUiCore(css) as { name: string }[];
    expect(rows.length).toBeGreaterThan(50);
    for (const r of rows) expect(doc).toContain("`" + r.name + "`");
  });
});
