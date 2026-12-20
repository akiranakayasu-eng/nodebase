import { describe, it, expect } from "vitest";
import { bend4, bend4Node, brainNode } from "../src/plugin";
import { defaultHerdParams } from "../src/model";
const ev = (node: typeof bend4Node, inputs: Record<string, unknown>, params: Record<string, unknown> = {}) => { const outputs: Record<string, unknown> = {}; node.evaluate({ inputs, params, outputs, state: {}, dt: 1 / 44, time: 0 } as never); return outputs; };
describe("herd.bend4 (brain -> 4-wire swarm drive)", () => {
  it("retreat bends away from the viewer, approach toward it, ignore stays off", () => {
    expect(bend4(1, 1, 0, 1)).toEqual([1, 0, 0, 0]);   // viewer east, approach: east wire
    expect(bend4(1, 1, 0, -1)).toEqual([0, 0, 1, 0]);  // viewer east, retreat: west wire
    expect(bend4(0.5, 0, 1, -1)).toEqual([0, 0, 0, 0.5]);
    expect(bend4(1, 1, 0, 0)).toEqual([0, 0, 0, 0]);
  });
  it("output length equals individuals x segments x 4, the layout of actuator.swarm's drive", () => {
    const n = 100, o = ev(bend4Node, { drive: new Float32Array(n).fill(0.5), dirX: new Float32Array(n).fill(1), dirY: new Float32Array(n), toward: new Float32Array(n).fill(1) }, { segments: 3 });
    expect((o.drive as Float32Array).length).toBe(n * 3 * 4);
  });
  it("the brain publishes the direction outputs the bridge needs", () => {
    const names = (brainNode.outputs as unknown as (p: Record<string, unknown>) => { name: string }[])({}).map((p) => p.name); expect(names).toEqual(expect.arrayContaining(["dirX", "dirY", "toward", "drive"]));
    const o = ev(brainNode, { viewerX: Float32Array.of(0.5), viewerY: Float32Array.of(0.5) }, { ...defaultHerdParams(), count: 20, anchored: 1 });
    expect((o.dirX as Float32Array).length).toBe(20);
  });
});
