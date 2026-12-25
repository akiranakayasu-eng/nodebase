import { describe, it, expect } from "vitest";
import { createHandSource } from "../src/senseHand";
import { leapFrameToSamples, leapWorldPoints, startLeap, replayLeap, createLeapRecorder, mockLeapFrame, type SocketLike } from "../src/senseLeap";

const sock = (): SocketLike & { open(): void; msg(d: unknown): void; fail(): void } => { const s = { onopen: null, onmessage: null, onclose: null, onerror: null, sent: [] as string[], send(x: string) { this.sent.push(x); }, close() { (s as SocketLike).onclose?.(); }, open() { s.onopen?.(); }, msg(d: unknown) { s.onmessage?.({ data: typeof d === "string" ? d : JSON.stringify(d) }); }, fail() { s.onerror?.(); s.onclose?.(); } } as never; return s as never; };
describe("leap hand source", () => {
  it("turns a v6 frame into a hand with bones for 5 fingers x 4 bones and 21 world points", () => {
    const [h] = leapFrameToSamples(mockLeapFrame(0, 0)); expect(h.side).toBe("right"); expect(h.f.present).toBe(1);
    expect(Object.keys(h.bones!.fingers).sort()).toEqual(["index", "middle", "pinky", "ring", "thumb"]); for (const f of Object.values(h.bones!.fingers)) expect(f.length).toBe(4);
    expect(leapWorldPoints(h.bones!).length).toBe(21); expect(h.world!.length).toBe(21);
  });
  it("closing the fingers lowers openness", () => { const o = (b: number) => leapFrameToSamples(mockLeapFrame(0, b))[0].f.openness; expect(o(1)).toBeLessThan(o(0)); });
  it("malformed frames give no hands and never throw", () => { for (const x of [null, 5, "x", {}, { hands: 3 }, { hands: [null, {}] }, { hands: [{ id: 1, type: "left" }], pointables: [{ handId: 1, type: 0 }] }]) expect(leapFrameToSamples(x)).toEqual([]); });
  it("startLeap: starting → running on open, hands reach the source, stop closes; a bad frame is skipped", () => {
    const src = createHandSource(() => 0), s = sock(), st: string[] = []; const r = startLeap({ source: src, socket: () => s, onStatus: (x) => st.push(x) }); expect(r.status()).toBe("starting"); s.open(); expect(r.status()).toBe("running");
    s.msg("not json"); s.msg(mockLeapFrame(0, 0)); expect(src.count()).toBe(1); expect(src.bones({ side: "right" })?.fingers.thumb.length).toBe(4); r.stop(); expect(src.count()).toBe(0); expect(st).toEqual(["starting", "running", "stopped"]);
  });
  it("startLeap: no service → unavailable (no throw); no WebSocket at all → unavailable", () => {
    const s = sock(), r = startLeap({ source: createHandSource(), socket: () => s }); s.fail(); expect(r.status()).toBe("unavailable");
    const g = globalThis as unknown as { WebSocket?: unknown }; const keep = g.WebSocket; delete g.WebSocket; expect(startLeap({ source: createHandSource() }).status()).toBe("unavailable"); if (keep) g.WebSocket = keep;
  });
  it("replay plays recorded frames at their pace and stops at the end", () => {
    const rec = createLeapRecorder(); rec.push(mockLeapFrame(0, 0)); rec.push(mockLeapFrame(0.1, 0.5)); rec.push({ junk: true }); expect(rec.count()).toBe(3);
    const src = createHandSource(() => 0), q: { cb: () => void; ms: number }[] = []; const r = replayLeap(rec.toJsonl() + "\nbroken line", { source: src, schedule: (cb, ms) => { q.push({ cb, ms }); return () => {}; } });
    expect(src.count()).toBe(1); expect(Math.round(q[0].ms)).toBe(100); q.shift()!.cb(); expect(r.status()).toBe("running"); q.shift()?.cb(); expect(r.status()).toBe("stopped");
  });
  it("an empty recording is unavailable", () => { expect(replayLeap("", { source: createHandSource() }).status()).toBe("unavailable"); });
});
