import { describe, it, expect } from "vitest";
import { runIOTick, type IODef } from "../src";

const engine = { time: 1.5, output: (id: string, port: string) => (id === "n" && port === "out" ? 42 : undefined) };
describe("io adapters", () => {
  it("calls onTick after a tick with the outputs and a send bound to the adapter id", () => {
    const sent: [string, unknown][] = [];
    const ios: IODef[] = [{ id: "a", onTick: (c) => c.send({ v: c.output("n", "out"), t: c.time }) }, { id: "b" }];
    runIOTick(ios, engine, (id, p) => sent.push([id, p]));
    expect(sent).toEqual([["a", { v: 42, t: 1.5 }]]);
  });
  it("one failing adapter does not stop the others", () => {
    const errs: string[] = []; let ran = 0;
    runIOTick([{ id: "bad", onTick: () => { throw new Error("x"); } }, { id: "ok", onTick: () => { ran++; } }], engine, undefined, (id) => errs.push(id));
    expect(errs).toEqual(["bad"]); expect(ran).toBe(1);
  });
  it("send is a no-op without a desktop shell", () => {
    expect(() => runIOTick([{ id: "a", onTick: (c) => c.send(1) }], engine, undefined)).not.toThrow();
  });
});
