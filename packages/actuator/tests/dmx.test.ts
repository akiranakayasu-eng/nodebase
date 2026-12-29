import { describe, it, expect } from "vitest";
import { wiresToMainSelect, packFrames, packChannels5, sessionArm, sessionGo } from "../src/dmx";
describe("DMX 5ch packing (meaning read from the PIC firmware source)", () => {
  it("the firmware drives ONE wire: the strongest one, select = 1..4 (E, N, W, S)", () => {
    expect(wiresToMainSelect(1, 0, 0, 0)).toEqual({ main: 1, select: 1 });
    expect(wiresToMainSelect(0, 0.5, 0, 0)).toEqual({ main: 0.5, select: 2 });
    expect(wiresToMainSelect(0, 0, 0.3, 0.1)).toEqual({ main: 0.3, select: 3 });
    expect(wiresToMainSelect(0, 0, 0, 1)).toEqual({ main: 1, select: 4 });
  });
  it("nothing above the floor means select 0 and main 0 (all wires off)", () => {
    expect(wiresToMainSelect(0, 0.01, 0, 0)).toEqual({ main: 0, select: 0 });
  });
  it("not armed writes zeros only (no current)", () => {
    const d = Float32Array.from([1, 0, 0, 0, 0, 1, 0, 0]);
    const off = packFrames(d, { armed: false }).get(1)!; expect(off.every((v) => v === 0)).toBe(true);
  });
  it("armed packs R,G,B,Main,Select per unit and caps Main at mainMax (default 0.2)", () => {
    const d = Float32Array.from([1, 0, 0, 0, 0, 1, 0, 0]);
    const on = packFrames(d, { armed: true, led: 0.5 }).get(1)!;
    expect(Array.from(on.slice(0, 10))).toEqual([128, 128, 128, 51, 1, 128, 128, 128, 51, 2]);
    const hi = packFrames(d, { armed: true, mainMax: 1 }).get(1)!; expect(hi[3]).toBe(255);
  });
  it("102 units fill a universe and the next unit goes to the next one", () => {
    const d = new Float32Array(103 * 4).fill(0); d[102 * 4] = 1;
    const f = packFrames(d, { armed: true, firstUniverse: 7, mainMax: 1 });
    expect([...f.keys()]).toEqual([7, 8]); expect(f.get(8)![3]).toBe(255); expect(f.get(8)![4]).toBe(1); expect(f.get(7)![509]).toBe(0);
  });
  it("packChannels5 clamps", () => { expect(Array.from(packChannels5(-1, 300, 1, 2, 3))).toEqual([0, 255, 1, 2, 3]); });
});
import { realizeDrive, LIMITS, publishFrames, actuatorFrames, createActuatorSacnAdapter, requestZeroFrames } from "../src/dmx";
describe("what the real device can do", () => {
  it("only the strongest wire is on and Main is capped (the simulation in 'real' mode follows this)", () => {
    const r = realizeDrive(Float32Array.from([0.9, 0.5, 0, 0, 0, 0, 0.3, 0.1]));
    expect(Array.from(r).map((v) => Math.round(v * 1000) / 1000)).toEqual([LIMITS.mainMax, 0, 0, 0, 0, 0, LIMITS.mainMax, 0]);
  });
  it("two actuator.dmx nodes keep their own frames; zero frames are sent after a request", () => {
    const a = {}, b = {}; publishFrames(a, new Map([[1, Uint8Array.from({ length: 512 }, () => 7)]])); publishFrames(b, new Map([[2, Uint8Array.from({ length: 512 }, () => 9)]]));
    expect([...actuatorFrames.keys()].sort()).toEqual([1, 2]);
    const sent: { universe: number; slots: Uint8Array }[] = []; requestZeroFrames(2);
    const ad = createActuatorSacnAdapter(); const tick = () => ad.onTick!({ send: (m: unknown) => sent.push(m as { universe: number; slots: Uint8Array }) } as never);
    tick(); expect(sent.every((m) => m.slots.every((v) => v === 0))).toBe(true); tick(); tick(); expect(sent[sent.length - 1].slots[0] !== 0).toBe(true);
  });
});
describe("stop notification", () => {
  it("onStop sends all-zero frames for every universe at once (the firmware keeps its last value otherwise)", () => {
    publishFrames({}, new Map([[1, Uint8Array.from({ length: 512 }, () => 200)]]));
    const sent: { universe: number; slots: Uint8Array }[] = [];
    createActuatorSacnAdapter().onStop!({ reason: "stopAll", send: (m: unknown) => sent.push(m as { universe: number; slots: Uint8Array }) });
    expect(sent.length > 0).toBe(true); expect(sent.every((m) => m.slots.every((v) => v === 0))).toBe(true);
  });
});
describe("session arm", () => {
  it("is off at start, so a saved armed=1 cannot arm a loaded project", () => { expect(sessionArm.on).toBe(false); });
  it("Go is off at start too: output needs ARM and Go", () => { expect(sessionGo.on).toBe(false); });
});
