import { describe, it, expect } from "vitest";
import { createEnttecTarget, createSacnTarget, type SerialLike } from "../src/index";

describe("output targets are safe by default", () => {
  it("sACN: off by default; dry-run counts frames but sends nothing; live sends within the universe range", () => {
    const sent: [string, number][] = [];
    const t = createSacnTarget({ socket: { send: (m, _p, a) => sent.push([a, m[108]]) } });
    t.push(1, [1], 0); expect(t.controller.target.stats.sent).toBe(0);
    t.controller.target.setEnabled(true);
    t.push(1, [1], 100); expect(t.controller.target.stats.sent).toBe(1); expect(sent.length).toBe(0); // dry-run
    t.controller.target.setDryRun(false);
    t.push(1, [1], 200); t.push(2, [1], 300); // universe 2 is outside 1..1
    expect(sent).toEqual([["239.255.0.1", 100]]);
    t.controller.target.set("mode", "unicast"); t.controller.target.set("host", "10.0.0.5");
    t.push(1, [1], 400); expect(sent[1][0]).toBe("10.0.0.5");
    expect(t.controller.target.stats.failed).toBe(0);
  });
  it("sACN: frame limiter, fps readout, all-zero button", () => {
    const sent: number[] = [];
    const t = createSacnTarget({ socket: { send: (m) => sent.push(m.length) } });
    t.controller.target.setEnabled(true); t.controller.target.setDryRun(false); t.controller.target.set("fps", 10);
    for (let ms = 0; ms <= 1000; ms += 10) t.push(1, [1], ms);
    expect(sent.length).toBeGreaterThan(9); expect(sent.length).toBeLessThan(13);
    expect(t.controller.target.stats.fps).toBeGreaterThan(8);
    sent.length = 0; t.controller.target.zero(); expect(sent.length).toBe(1); // zero DATA only: no stream-terminated flag
  });
  it("sACN: while all-zero is held, no stream-terminated packet is sent (one per disconnect only)", () => {
    const sent: { len: number; opt: number }[] = [];
    const t = createSacnTarget({ socket: { send: (m) => sent.push({ len: m.length, opt: (m as Uint8Array)[112] }) } });
    t.controller.target.setEnabled(true); t.controller.target.setDryRun(false);
    t.controller.target.zero(); for (let ms = 0; ms < 1000; ms += 23) t.push(1, [1], ms);
    expect(sent.length).toBeGreaterThan(20); expect(sent.every((x) => (x.opt & 0x40) === 0)).toBe(true);
    sent.length = 0; t.dispose(); expect(sent.length).toBe(3); expect(sent.every((x) => (x.opt & 0x40) !== 0)).toBe(true);
  });
  it("ENTTEC: dry-run never opens the port; live opens the chosen port and writes", async () => {
    const opened: string[] = []; const written: Uint8Array[] = [];
    const port: SerialLike = { write: (d, cb) => { written.push(d); cb?.(null); }, close: (cb) => cb?.(null), on: () => {} };
    const t = createEnttecTarget({ list: async () => [{ path: "/dev/ttyUSB0", vendorId: "0403" }], sender: (o) => ({
      state: "open" as const, open: async () => { opened.push(o.path); }, sendFrame: (s) => { written.push(new Uint8Array(s as ArrayLike<number> as never)); return true; }, blackout: () => true, close: async () => {} }) });
    const f = t.controller.target.fields.find((x) => x.id === "port")!;
    expect((await f.options!()).map((x) => x.value)).toEqual(["/dev/ttyUSB0"]);
    t.controller.target.set("port", "/dev/ttyUSB0"); t.controller.target.setEnabled(true);
    t.push([1, 2], 0); expect(opened.length).toBe(0); expect(t.controller.target.stats.sent).toBe(1);
    t.controller.target.setDryRun(false);
    t.push([1, 2], 100); expect(opened).toEqual(["/dev/ttyUSB0"]);
    void port;
  });
});
