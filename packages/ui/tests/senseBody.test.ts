import { describe, it, expect, vi } from "vitest";
import { bodyNodeTypes, pushBodyFrame, bodyState, connectBody, playBodyRecording, stopBody } from "../src/senseBody";
const j = Array.from({ length: 32 }, (_, k) => ({ x: k * 0.1, y: 1, z: 2, conf: 0.9 }));
const run = (type: string, params: Record<string, unknown> = {}) => { const n = bodyNodeTypes.find((t) => t.type === type)!; const outputs: Record<string, unknown> = {}; n.evaluate({ inputs: {}, outputs, state: {}, params, time: 0, dt: 0, rng: Math.random } as never); return Object.fromEntries(Object.entries(outputs).map(([k, v]) => [k, (v as Float32Array)[0]])); };
describe("body input nodes", () => {
  it("presence, centre, joint and hands read the latest frame", () => {
    pushBodyFrame({ present: true, foreground: 0.4, bodies: [{ id: 1, joints: j }] }, 1000); pushBodyFrame({ present: true, foreground: 0.4, bodies: [{ id: 1, joints: j }] }, 1100);
    expect(run("sense.body.presence")).toMatchObject({ present: 1, count: 1 }); expect(run("sense.body.presence").foreground).toBeCloseTo(0.4, 5);
    expect(run("sense.body.center").z).toBeCloseTo(2, 5);
    expect(run("sense.body.joint", { joint: 26 }).x).toBeCloseTo(2.6, 5); expect(run("sense.body.joint", { joint: 3, body: 5 })).toMatchObject({ x: 0, conf: 0 });
    expect(run("sense.body.hands").lx).toBeCloseTo(0.8, 5); expect(run("sense.body.hands").rx).toBeCloseTo(1.5, 4);
  });
  it("plays a recording in a loop, and stops back to nothing", () => {
    vi.useFakeTimers(); playBodyRecording(JSON.stringify({ present: true, centroid: [0, 0, 1] }) + "\n" + JSON.stringify({ present: false }), 10);
    vi.advanceTimersByTime(250); expect(bodyState().source).toBe("recording"); expect(bodyState().frames).toBeGreaterThanOrEqual(2);
    stopBody(); expect(bodyState().source).toBe("off"); expect(run("sense.body.presence").present).toBe(0); vi.useRealTimers();
  });
  it("connects through an injected socket and reads its messages", () => {
    const ws: Record<string, unknown> = { close: vi.fn() }; connectBody("ws://example.invalid:9101", () => ws as never);
    (ws.onmessage as (e: { data: string }) => void)({ data: JSON.stringify({ present: true, centroid: [1, 0, 3] }) }); expect(run("sense.body.center").x).toBe(1);
    stopBody(); expect(ws.close).toHaveBeenCalled();
  });
});
