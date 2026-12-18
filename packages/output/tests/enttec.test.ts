import { describe, it, expect } from "vitest";
import { buildEnttecFrame, createEnttecSender, listEnttecPorts, buildSacnPacket, buildSacnSync, createSender, createFrameLimiter, type SerialLike } from "../src/index";

const cid = new Uint8Array(16).fill(1);
function fakePort() {
  const written: Uint8Array[] = []; const h: Record<string, ((e?: Error) => void)[]> = {};
  const port: SerialLike = { write: (d, cb) => { written.push(d); cb?.(null); }, close: (cb) => cb?.(null), on: (ev, fn) => { (h[ev] ??= []).push(fn); } };
  return { port, written, fire: (ev: string, e?: Error) => (h[ev] ?? []).forEach((f) => f(e)) };
}

describe("ENTTEC frame", () => {
  it("wraps start code + slots in 0x7E label 6 ... 0xE7", () => {
    const f = buildEnttecFrame([1, 2, 3]);
    expect([...f]).toEqual([0x7e, 6, 4, 0, 0, 1, 2, 3, 0xe7]);
  });
  it("512 slots: length 513 = 0x0201", () => {
    const f = buildEnttecFrame(new Uint8Array(512));
    expect(f.length).toBe(518); expect(f[2]).toBe(0x01); expect(f[3]).toBe(0x02); expect(f[517]).toBe(0xe7);
  });
  it("rejects bad sizes", () => { expect(() => buildEnttecFrame([])).toThrow(); expect(() => buildEnttecFrame(new Uint8Array(513))).toThrow(); });
});
describe("ENTTEC sender", () => {
  it("drops frames until open, then writes; blackout writes zeros", async () => {
    const fp = fakePort();
    const s = createEnttecSender({ path: "/dev/x", openPort: async () => fp.port });
    expect(s.sendFrame([1])).toBe(false);
    await s.open(); expect(s.state).toBe("open");
    expect(s.sendFrame([9])).toBe(true); expect(s.blackout()).toBe(true);
    expect(fp.written.length).toBe(2); expect(fp.written[0][5]).toBe(9); expect(fp.written[1].length).toBe(518);
    await s.close(); expect(s.state).toBe("closed"); expect(s.sendFrame([1])).toBe(false);
  });
  it("reconnects after the port errors, with backoff", async () => {
    const ports = [fakePort(), fakePort()]; let n = 0; const timers: [() => void, number][] = []; const errs: unknown[] = [];
    const s = createEnttecSender({ path: "p", openPort: async () => ports[n++].port, setTimer: (fn, ms) => { timers.push([fn, ms]); return 1; }, clearTimer: () => {}, onError: (e) => errs.push(e), reconnectMs: [100, 200] });
    await s.open(); ports[0].fire("error", new Error("unplugged"));
    expect(s.state).toBe("reconnecting"); expect(errs.length).toBe(1); expect(timers[0][1]).toBe(100);
    timers[0][0](); await Promise.resolve(); await Promise.resolve();
    expect(s.state).toBe("open"); expect(s.sendFrame([5])).toBe(true); expect(ports[1].written.length).toBe(1);
  });
  it("open failure with reconnect disabled throws", async () => {
    const s = createEnttecSender({ path: "p", openPort: async () => { throw new Error("busy"); }, reconnectMs: [] });
    await expect(s.open()).rejects.toThrow();
  });
  it("lists only FTDI ports by default", async () => {
    const list = async () => [{ path: "a", vendorId: "0403" }, { path: "b", vendorId: "1234" }];
    expect((await listEnttecPorts({ list })).map((p) => p.path)).toEqual(["a"]);
    expect((await listEnttecPorts({ list, all: true })).length).toBe(2);
  });
});
describe("sACN extras", () => {
  it("priority, sync address and terminate bit", () => {
    const p = buildSacnPacket({ universe: 1, sequence: 0, slots: [1], cid, priority: 150, syncUniverse: 7, terminate: true });
    expect(p[108]).toBe(150); expect(new DataView(p.buffer).getUint16(109)).toBe(7); expect(p[112]).toBe(0x40);
    expect(buildSacnPacket({ universe: 1, sequence: 0, slots: [1], cid, priority: 999 })[108]).toBe(200);
  });
  it("sync packet layout", () => {
    const p = buildSacnSync({ syncUniverse: 7, sequence: 3, cid }); const dv = new DataView(p.buffer);
    expect(p.length).toBe(49); expect(dv.getUint32(18)).toBe(8); expect(dv.getUint32(40)).toBe(1); expect(p[44]).toBe(3); expect(dv.getUint16(45)).toBe(7);
    expect(dv.getUint16(16)).toBe(0x7000 | 33);
  });
  it("sender: unicast, terminate x3, blackout, sync (dry-run socket)", () => {
    const sent: [number, string, number][] = [];
    const s = createSender({ socket: { send: (m, _port, addr) => sent.push([m.length, addr, m[108]]) }, cid, priority: 120 });
    s.sendSacn(2, [1, 2], { unicast: "10.0.0.9" }); s.sendSacn(2, [1]);
    expect(sent[0][1]).toBe("10.0.0.9"); expect(sent[1][1]).toBe("239.255.0.2"); expect(sent[1][2]).toBe(120);
    sent.length = 0; s.blackoutSacn(3); expect(sent.length).toBe(4); expect(sent[0][0]).toBe(638);
    sent.length = 0; s.sendSacnSync(9); expect(sent[0][0]).toBe(49); expect(sent[0][1]).toBe("239.255.0.9");
  });
  it("frame limiter caps the rate", () => {
    const l = createFrameLimiter(40); const ok = [0, 10, 25, 26, 50, 75].filter((t) => l.allow(t));
    expect(ok).toEqual([0, 25, 50, 75]);
  });
});
