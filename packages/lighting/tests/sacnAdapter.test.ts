import { describe, it, expect } from "vitest";
import { universeNodeType, createSacnAdapter, universeFrames, SACN_ADAPTER_ID, createLightingPlugin } from "../src/index";
import { Registry, runIOTick } from "../../core/src";

describe("sACN adapter", () => {
  it("a universe node publishes its frame under its universe number, and the adapter sends it each tick", () => {
    universeFrames.clear();
    const out: Record<string, unknown> = {};
    universeNodeType.evaluate({ inputs: { f1: new Uint8Array([9, 8]) }, outputs: out, state: {}, params: { universe: 3, count: 1, addresses: [5] }, time: 0, dt: 1 / 44, rng: () => 0.5 });
    expect(universeFrames.get(3)?.slice(4, 6)).toEqual(new Uint8Array([9, 8]));
    const sent: [string, unknown][] = [];
    runIOTick([createSacnAdapter()], { time: 0, output: () => undefined }, (id, p) => sent.push([id, p]));
    expect(sent.length).toBe(1);
    expect(sent[0][0]).toBe(SACN_ADAPTER_ID);
    expect((sent[0][1] as { universe: number }).universe).toBe(3);
  });
  it("an out-of-range universe number is not published", () => {
    universeFrames.clear();
    universeNodeType.evaluate({ inputs: {}, outputs: {}, state: {}, params: { universe: 0 }, time: 0, dt: 1, rng: () => 0.5 });
    expect(universeFrames.size).toBe(0);
  });
  it("the plugin registers the adapter", () => {
    const r = new Registry(); r.use(createLightingPlugin());
    expect(r.ios.has(SACN_ADAPTER_ID)).toBe(true);
  });
});
