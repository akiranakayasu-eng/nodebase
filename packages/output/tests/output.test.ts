import { describe, it, expect } from "vitest";
import { buildSacnPacket, sacnMulticastAddress, buildArtDmx, createSender } from "../src/index";

const cid = new Uint8Array(16).map((_, i) => i + 1);

describe("sACN", () => {
  it("builds a correct 512-slot packet header", () => {
    const slots = new Uint8Array(512).fill(7);
    const p = buildSacnPacket({ universe: 1, sequence: 5, slots, cid, sourceName: "t" });
    expect(p.length).toBe(638);
    const dv = new DataView(p.buffer);
    expect(dv.getUint16(0)).toBe(0x0010);
    expect(String.fromCharCode(...p.slice(4, 13))).toBe("ASC-E1.17");
    expect(dv.getUint16(16)).toBe(0x7000 | (638 - 16));
    expect(dv.getUint32(18)).toBe(4);
    expect([...p.slice(22, 38)]).toEqual([...cid]);
    expect(dv.getUint16(38)).toBe(0x7000 | (638 - 38));
    expect(dv.getUint32(40)).toBe(2);
    expect(p[44]).toBe(0x74);
    expect(p[108]).toBe(100);
    expect(p[111]).toBe(5);
    expect(dv.getUint16(113)).toBe(1);
    expect(dv.getUint16(115)).toBe(0x7000 | (638 - 115));
    expect(dv.getUint16(123)).toBe(513);
    expect(p[125]).toBe(0);
    expect(p[126]).toBe(7);
    expect(p[637]).toBe(7);
  });
  it("handles 1 slot and rejects bad sizes", () => {
    const p = buildSacnPacket({ universe: 2, sequence: 0, slots: [255], cid });
    expect(p.length).toBe(127);
    expect(p[126]).toBe(255);
    expect(new DataView(p.buffer).getUint16(123)).toBe(2);
    expect(() => buildSacnPacket({ universe: 1, sequence: 0, slots: [], cid })).toThrow();
    expect(() => buildSacnPacket({ universe: 1, sequence: 0, slots: new Uint8Array(513), cid })).toThrow();
  });
  it("computes multicast addresses", () => {
    expect(sacnMulticastAddress(1)).toBe("239.255.0.1");
    expect(sacnMulticastAddress(256)).toBe("239.255.1.0");
  });
});

describe("Art-Net", () => {
  it("builds header and rounds odd lengths up", () => {
    const p = buildArtDmx({ universe: 0x0102, sequence: 3, slots: [1, 2, 3] });
    expect(String.fromCharCode(...p.slice(0, 7))).toBe("Art-Net");
    expect(p[7]).toBe(0);
    expect([p[8], p[9]]).toEqual([0x00, 0x50]);
    expect(p[11]).toBe(14);
    expect(p[12]).toBe(3);
    expect([p[14], p[15]]).toEqual([0x02, 0x01]);
    expect([p[16], p[17]]).toEqual([0, 4]);
    expect([...p.slice(18)]).toEqual([1, 2, 3, 0]);
  });
});

describe("sender", () => {
  it("sends to the right place and cycles sequence", () => {
    const sent: { msg: Uint8Array; port: number; addr: string }[] = [];
    const s = createSender({ socket: { send: (msg, port, addr) => void sent.push({ msg, port, addr }) }, cid });
    for (let i = 0; i < 257; i++) s.sendSacn(1, [1]);
    s.sendArtnet("10.0.0.5", 1, [1, 2]);
    expect(sent[0]!.port).toBe(5568);
    expect(sent[0]!.addr).toBe("239.255.0.1");
    expect(sent[0]!.msg[111]).toBe(0);
    expect(sent[255]!.msg[111]).toBe(255);
    expect(sent[256]!.msg[111]).toBe(0);
    expect(sent[257]!.port).toBe(6454);
    expect(sent[257]!.addr).toBe("10.0.0.5");
  });
});
