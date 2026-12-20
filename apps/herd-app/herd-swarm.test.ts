// Brain -> 4-wire drive -> a swarm of tentacles: the connection Herd Studio offers to nagi (no hardware).
import { describe, it, expect } from "vitest";
import { createEngine, Registry, type Graph } from "../../packages/core/src";
import { stdPlugin } from "../../packages/std/src";
import { actuatorPlugin } from "../../packages/actuator/src";
import { herdPlugin } from "../../packages/herd/src";

const graph = (n: number): Graph => ({ schemaVersion: 2, nodes: [
  { id: "vx", type: "std.const", pos: [0, 0], params: { value: 0.5 } }, { id: "vy", type: "std.const", pos: [0, 0], params: { value: 0.5 } },
  { id: "brain", type: "herd.brain", pos: [0, 0], params: { count: n, anchored: 1, friendly: 0, ignore: 0, sensRange: 0.5, sensSpread: 0 } },
  { id: "b4", type: "herd.bend4", pos: [0, 0], params: {} }, { id: "swarm", type: "actuator.swarm", pos: [0, 0], params: { count: n, cols: 10, surface: 0 } }],
  edges: [{ from: ["vx", "out"], to: ["brain", "viewerX"] }, { from: ["vy", "out"], to: ["brain", "viewerY"] },
    { from: ["brain", "drive"], to: ["b4", "drive"] }, { from: ["brain", "dirX"], to: ["b4", "dirX"] }, { from: ["brain", "dirY"], to: ["b4", "dirY"] }, { from: ["brain", "toward"], to: ["b4", "toward"] },
    { from: ["b4", "drive"], to: ["swarm", "drive"] }], groups: [] } as unknown as Graph);
describe("herd brain drives a tentacle swarm", () => {
  it("tentacles near the viewer bend, far ones stay straighter; drive length matches the swarm", () => {
    const reg = new Registry(); reg.use(stdPlugin); reg.use(actuatorPlugin); reg.use(herdPlugin);
    const e = createEngine(graph(100), reg, { dt: 1 / 44, seed: 1 }); e.runSteps(120);
    expect((e.output("b4", "drive") as Float32Array).length).toBe(400);
    const tx = e.output("swarm", "tipX") as Float32Array, ty = e.output("swarm", "tipY") as Float32Array, mood = e.output("brain", "mood") as Float32Array, px = e.output("brain", "posX") as Float32Array, py = e.output("brain", "posY") as Float32Array;
    expect(tx.length).toBe(100);
    const bend = (i: number) => Math.hypot(tx[i], ty[i]); let near = 0, far = 0;
    for (let i = 0; i < 100; i++) { const d = Math.hypot(px[i] - 0.5, py[i] - 0.5); if (d < 0.2) near = Math.max(near, bend(i)); if (d > 0.6) far = Math.max(far, bend(i)); }
    expect(Math.max(...mood)).toBeGreaterThan(0.5); expect(near).toBeGreaterThan(far);
  });
});
