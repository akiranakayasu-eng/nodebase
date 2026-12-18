/// <reference lib="dom" />
// Browser demo for tests/browser/stage-check.mjs: the scene-form 3D stage in a fixed box (lights on, haze, two people).
import { createStagePanel } from "../../src";
const th = location.hash;
document.body.style.margin = "0"; document.body.innerHTML = '<div id="wrap" style="position:relative;width:520px;height:380px;background:#0b0d12;color:#ddd;font-family:system-ui,sans-serif"><div id="box" style="position:absolute;inset:0"></div></div>';
const scene = { room: { width: 5.5, depth: 7.5, height: 3 }, haze: th.endsWith("-nohaze") ? 0 : 0.6, lights: [{ id: "a", position: [-1.6, 3, -1.5] as [number, number, number], pan: -10, tilt: 25, shape: "round" as const, beamDeg: 28 }, { id: "b", position: [0, 3, -1.5] as [number, number, number], pan: 0, tilt: 10, shape: "panel" as const, beamDeg: 40 }, { id: "c", position: [1.6, 3, -1.5] as [number, number, number], pan: 10, tilt: 25, shape: "round" as const, beamDeg: 28 }], people: [{ x: 0, z: 0.2 }, { x: -1.3, z: 1.2, pose: "sit" as const }] };
const looks = { a: { intensity: 1, color: [1, 0.35, 0.2] as [number, number, number] }, b: { intensity: 0.8, color: [0.3, 0.6, 1] as [number, number, number] }, c: { intensity: 1, color: [0.4, 1, 0.5] as [number, number, number] } };
createStagePanel({ scene: () => scene, looks: () => looks }).mount(document.getElementById("box") as never, { getGraph: () => ({ nodes: [] }), getOutput: () => undefined } as never);
