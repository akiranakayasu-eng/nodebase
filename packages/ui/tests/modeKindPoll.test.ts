import { describe, expect, it } from "vitest";
import { modeKindPoll, type WorkspaceDef } from "../src/workspaces";

const d = (id: string, panels?: string[]): WorkspaceDef => ({ id, ja: id, en: id, areas: { main: ["canvas"] }, panels });
describe("modeKindPoll", () => {
  it("is null when no mode claims the kind", () => { expect(modeKindPoll("sense", [d("a"), d("b", ["body"])])).toBeNull(); });
  it("offers a kind only in the mode that declares it", () => { expect(modeKindPoll("sense", [d("a"), d("show", ["sense"])])).toEqual({ eq: ["workspace", "show"] }); });
  it("any-of when several modes declare it", () => { expect(modeKindPoll("sense", [d("a", ["sense"]), d("b", ["sense"]), d("c")])).toEqual({ any: [{ eq: ["workspace", "a"] }, { eq: ["workspace", "b"] }] }); });
  it("compares the kind id (normalised panel id)", () => { expect(modeKindPoll("nodebase.output", [d("a", ["Nodebase.Output"])], (x) => x.toLowerCase())).toEqual({ eq: ["workspace", "a"] }); });
});
