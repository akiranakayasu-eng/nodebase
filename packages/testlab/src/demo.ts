import type { Graph } from "../../core/src";
import type { GroupDef } from "../../core/src";

const N = (id: string, type: string, pos: [number, number], params: Record<string, unknown> = {}) => ({ id, type, pos, params });

/** Group: one sine wave shaped by clamp. Instances can override "s.freq" etc. */
export const waveGroup: GroupDef = {
  id: "wave",
  nodes: [N("s", "std.sine", [0, 0], { freq: 0.5, spread: 1 }), N("c", "std.clamp", [200, 0], { min: 0, max: 1 })],
  edges: [{ from: ["s", "out"], to: ["c", "in"] }],
  inputs: [{ name: "in", node: "s", port: "in" }], outputs: [{ name: "out", node: "c", port: "out" }],
};

/** A graph that touches every feature: dummy sources, std nodes, a group (duplicated with overrides), probes, and the actuator policy node. */
export function demoGraph(): Graph {
  return {
    schemaVersion: 1, plugins: [{ id: "std", version: "0.0.1" }, { id: "testlab", version: "0.0.1" }], assets: [], groups: [waveGroup],
    nodes: [
      N("param", "dummy.param", [20, 20], { value: 0.5, length: 16 }),
      N("lfo", "dummy.lfo", [20, 160], { freq: 0.5, length: 16, spread: 1 }),
      N("counter", "dummy.counter", [20, 300], { modulo: 100 }),
      N("steps", "dummy.steps", [20, 400], {}),
      N("mix", "std.mix", [260, 60], {}),
      N("noise", "std.noise", [260, 240], { rate: 5 }),
      N("delay", "std.delay", [260, 380], { step: 1 }),
      N("w1", "group:wave", [500, 40], {}),
      N("w2", "group:wave", [500, 200], { "s.freq": 2 }),
      N("probeMix", "debug.probe", [740, 40], {}),
      N("probeW1", "debug.probe", [740, 200], {}),
      N("probeW2", "debug.probe", [740, 360], {}),
      N("probeDelay", "debug.probe", [500, 380], {}),
      N("policy", "actuator.policy", [740, 520], {}),
    ],
    edges: [
      { from: ["param", "out"], to: ["mix", "a"] }, { from: ["lfo", "out"], to: ["mix", "b"] }, { from: ["steps", "out"], to: ["mix", "t"] },
      { from: ["lfo", "out"], to: ["noise", "in"] }, { from: ["lfo", "out"], to: ["delay", "in"] },
      { from: ["lfo", "out"], to: ["w1", "in"] }, { from: ["lfo", "out"], to: ["w2", "in"] },
      { from: ["mix", "out"], to: ["probeMix", "in"] }, { from: ["w1", "out"], to: ["probeW1", "in"] }, { from: ["w2", "out"], to: ["probeW2", "in"] },
      { from: ["delay", "out"], to: ["probeDelay", "in"] },
    ],
  };
}
