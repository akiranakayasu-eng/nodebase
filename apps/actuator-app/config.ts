// アプリ側の設定: どのプラグインを組み込み、どのジョブを動かすか。基盤・シェルはここを知らない。
// App-side config: which plugins to embed and which jobs to run. The base and the shell do not know this file.
import type { Graph, Plugin } from "../../packages/core/src";
import { stdPlugin } from "../../packages/std/src";
import { actuatorPlugin, actuatorJobs, setDomWidgets } from "../../packages/actuator/src";
import { swarmViewPanel } from "../../packages/actuator/src/swarmview";
import { createStagePanel } from "../../packages/lighting/src/stagePanel";
import { portColor } from "../../packages/ui/src/theme";
import { testlabPlugin } from "../../packages/testlab/src";
import { domActionButton, domToggleButton, domNumberRow, domViewGizmo, domPictureView, onPanelResize, sensePlugin, sensePanel, bodyPanel, bodyPlugin, bodyFeaturesPlugin, linkPlugin } from "../../packages/ui/src";
import { registerModes } from "./modes";
import { activeWorkspace } from "../../packages/ui/src";
import { sessionArm } from "../../packages/actuator/src";
import { bindSettings } from "./settings";
import type { Registry } from "../../packages/core/src";
import { nagiScenario } from "./demo-scenario";
import { saveGraph, loadGraph } from "../../packages/core/src";
import { showTimelinePlugins, startShowClock } from "./show";
import { APP_ID } from "./ui-layout";

/** Working modes (Unit / Install / Show / Live) are registered once at start-up. */
registerModes(APP_ID);

/** This app's rule: wires connect only when their colours match (number/bundle/vec share blue). The base only asks; the rule lives here. */
const sameColourPlugin: Plugin = {
  id: "app.same-colour", version: "1.0.0", name: "Same-colour wiring", description: "Only ports of the same signal colour can be connected.",
  register(host) { host.setTypeRule((a, b) => (portColor[a] ?? portColor.bundle) === (portColor[b] ?? portColor.bundle)); },
};
// Show inputs: microphone / camera and depth / skeleton nodes, the link nodes that turn them into gains (wired in extend()), and the Inputs / Body panels, which only the Show mode offers (modes.ts `panels`).
const showInputsPlugin: Plugin = { id: "app.show-inputs", version: "1.0.0", name: "Show inputs", description: "Inputs and Body input panels for the Show mode.", requires: ["sense", "sense-body"], register(host) { host.registerPanel(sensePanel()); host.registerPanel(bodyPanel()); } };
// The base's DOM buttons and resize helper for the hand-drawn panels (the actuator package does not import the React ui itself).
setDomWidgets({ domActionButton, domToggleButton, domNumberRow, domViewGizmo: (ctl: unknown, opt?: object) => domViewGizmo(ctl as never, opt as never), domPictureView: (host: unknown, o: object) => domPictureView(host as HTMLElement, o as never), onPanelResize: (el: unknown, cb: () => void) => onPanelResize(el as Element, cb), loadRodFieldView: async () => { const m = await import("@nodebase/stage3d"); return (o: Record<string, unknown>) => m.createRodFieldView3D(o as never); } } as never);
export const plugins: Plugin[] = [stdPlugin, actuatorPlugin, testlabPlugin, sensePlugin, bodyPlugin, bodyFeaturesPlugin, linkPlugin, showInputsPlugin, ...showTimelinePlugins, sameColourPlugin];
startShowClock();
export const jobIds: string[] = Object.keys(actuatorJobs);
/** Training runs in a Web Worker so progress streams and Cancel terminates it. */
export const spawnWorker = (): Worker => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
/** App-side additions to the neutral demo graph. */
export function extend(graph: Graph): void {
  bindSettings(graph); // the Poses are saved with the file (app.actuator-lab.poses)
  // Bench panel: its sliders write the value of bench.a / .b / .c / .led (std.const); it reads x, ue and locked of bench.sma. b and c each drive their own sma.
  const n = (id: string, type: string, pos: [number, number], params: Record<string, unknown> = {}) => graph.nodes.push({ id, type, pos, params });
  n("bench.a", "std.const", [20, 540], { value: 0 }); n("bench.b", "std.const", [20, 640], { value: 0 }); n("bench.c", "std.const", [20, 740], { value: 0 }); n("bench.led", "std.const", [20, 840], { value: 0 }); n("bench.d", "std.const", [20, 440], { value: 0 });
  n("bench.sma", "actuator.sma", [260, 540]); n("bench.sma_b", "actuator.sma", [260, 660]); n("bench.sma_c", "actuator.sma", [260, 780]); n("bench.sma_d", "actuator.sma", [260, 420]);
  // Install / Show: a bunny of 1500 tentacles, one shared unit definition, a travelling wave (the Swarm panel reads node "swarm").
  const sw = { count: 1500, cols: 40, surface: 2 };
  n("swarm", "actuator.swarm", [520, 540], { ...sw, variation: 0.15, seed: 3 }); n("swarm.wave", "actuator.wave4", [260, 900], { ...sw, periodS: 4, wavelength: 0.6, angleDeg: 30 });
  // Scenes: two wave patterns, switched by the value track "scene" of the Show timeline (show.ts; the base timeline panel edits/plays it): scene 0 = slow wide wave, scene 1 = fast narrow wave from another direction.
  n("swarm.wave2", "actuator.wave4", [1240, 1400], { ...sw, periodS: 2.5, wavelength: 0.3, angleDeg: 120 }); n("show.scene", "timeline.value", [1480, 1400], { comp: "show", track: "scene" }); n("show.mix", "std.mix", [1720, 1400]);
  // Music: the loudness (smoothed, 0.3–1) scales the wave. With the microphone off it stays at 0.3, so the bunny still moves gently.
  n("show.level", "sense.audio.level", [20, 960]); n("show.smooth", "link.smooth", [260, 960], { attack: 0.05, release: 0.4 }); n("show.gain", "link.map", [500, 960], { inLo: 0, inHi: 0.5, outLo: 0.3, outHi: 1 }); n("show.scale", "std.mul", [1000, 960]); n("show.real", "actuator.realize", [1000, 1180]); n("show.src", "actuator.driveswitch", [1240, 1180]); n("show.dmx", "actuator.dmx", [1240, 960]);
  graph.edges.push({ from: ["show.mix", "out"], to: ["show.scale", "a"] }, { from: ["swarm.wave", "drive"], to: ["show.mix", "a"] }, { from: ["swarm.wave2", "drive"], to: ["show.mix", "b"] }, { from: ["show.scene", "out"], to: ["show.mix", "t"] }, { from: ["show.level", "level"], to: ["show.smooth", "in"] }, { from: ["show.smooth", "out"], to: ["show.gain", "in"] }, { from: ["show.gain", "out"], to: ["show.sum", "a"] }, { from: ["show.sum", "out"], to: ["show.limit", "in"] }, { from: ["show.limit", "out"], to: ["show.scale", "b"] }, { from: ["show.scale", "out"], to: ["show.src", "a"] }, { from: ["show.src", "drive"], to: ["show.real", "drive"] }, { from: ["show.real", "drive"], to: ["swarm", "drive"] }, { from: ["show.real", "drive"], to: ["show.dmx", "drive"] });
  // Viewers: how much of the camera picture moves (0–0.3 → 0–0.7) is added to the gain, so the bunny reacts more when people move in front of it. Depth/skeleton nodes (sense.body.*) are available the same way.
  n("show.cam", "sense.camera.motion", [20, 1400]); n("show.cam.smooth", "link.smooth", [260, 1400], { attack: 0.1, release: 0.8 }); n("show.cam.gain", "link.map", [500, 1400], { inLo: 0, inHi: 0.3, outLo: 0, outHi: 0.7 }); n("show.sum", "std.add", [760, 1400]); n("show.limit", "std.clamp", [1000, 1400], { min: 0, max: 1.5 });
  graph.edges.push({ from: ["show.cam", "amount"], to: ["show.cam.smooth", "in"] }, { from: ["show.cam.smooth", "out"], to: ["show.cam.gain", "in"] }, { from: ["show.cam.gain", "out"], to: ["show.sum", "b"] });
  // Unit: ONE tentacle (starts as one joint; the number of segments is set in Structure and reaches the swarm) and a travelling circle (the motion design of this unit type). Feed its drive to a swarm to repeat it.
  n("unit.motion", "actuator.motion", [260, 1020], { kind: 2, segments: 1, periodS: 4, lagS: 0.5, angleDeg: 0 }); n("unit", "actuator.swarm", [520, 1020], { count: 1, cols: 1, segments: 1, surface: 0 });
  // Voltage pattern slots of the single unit: slot 1 = the unit motion above, slots 2–4 = LFO patterns (a circle, an E–W back-and-forth, short pulses). The value track "pattern" of the Show timeline picks the slot (keys between two slots cross-fade).
  n("pat.2", "actuator.lfo4", [1200, 100], {}); n("pat.3", "actuator.lfo4", [1200, 330], { phaseN: 0, phaseW: 0.5, phaseS: 0, gainN: 0, gainS: 0 }); n("pat.4", "actuator.lfo4", [1200, 560], { wave: 5, freq: 0.5, bias: 1 }); n("pat.track", "timeline.value", [1480, 100], { comp: "show", track: "pattern" }); n("unit.sel", "actuator.pattern4", [1480, 330]);
  graph.edges.push({ from: ["unit.motion", "drive"], to: ["unit.sel", "a"] }, { from: ["pat.2", "drive"], to: ["unit.sel", "b"] }, { from: ["pat.3", "drive"], to: ["unit.sel", "c"] }, { from: ["pat.4", "drive"], to: ["unit.sel", "d"] }, { from: ["pat.track", "out"], to: ["unit.sel", "sel"] }, { from: ["unit.sel", "drive"], to: ["unit", "drive"] }, { from: ["unit.sel", "drive"], to: ["show.src", "b"] });
  graph.nodes.push({ id: "policy", type: "actuator.policy", pos: [740, 520], params: {} }); // kept last: a free node at the end of the list (the checks drop it onto a line)
  graph.edges.push({ from: ["bench.a", "out"], to: ["bench.sma", "drive"] }, { from: ["bench.b", "out"], to: ["bench.sma_b", "drive"] }, { from: ["bench.c", "out"], to: ["bench.sma_c", "drive"] }, { from: ["bench.d", "out"], to: ["bench.sma_d", "drive"] });
}

import { createHistory } from "../../packages/core/src";
import { createElement, Fragment } from "react";
import { makeLayout, loadUiCore, VersionLabel } from "./ui-layout";
import { createOneUndo } from "./undo";

/** What the editor needs from ui-core: the layout, and ONE undo sequence (ui-core keeps the order, each document's history is an owner). */
export async function makeHost(graph: Graph) {
  const core = await loadUiCore();
  const one = createOneUndo(core);
  return {
    layout: makeLayout(graph, core),
    toolbarExtra: createElement(Fragment, null, createElement(VersionLabel)),
    assistant: assistant as never, // the LLM panel: the shell passes host.assistant to the App (tools, state summary, description below)
    historyFor: (g: Graph, owner: string) => { const h = createHistory(g, { max: Infinity, onStep: one.onStep(owner) }); one.detach(owner); one.attach(owner, h); return h; },
    undoRedo: (redo: boolean) => { if (redo) one.redo(); else one.undo(); },
  };
}

/** The auto demo (nodebase.demo/1). The shell calls this with the live graph; the demo only points and reads (no tool reaches hardware), on a copy it can restore. */
export function makeDemo(ctx: { graph: Graph }) {
  const keep = () => saveGraph(ctx.graph);
  return {
    scenarios: [{ id: "nagi-tour", scenario: nagiScenario }],
    deviceTools: ["actuator.dmx.send"],
    async callTool(id: string, args: Record<string, unknown>) {
      if (id === "get") { const n = ctx.graph.nodes.find((x) => x.id === args.node); return n ? { ok: true as const, result: (n.params as Record<string, unknown>)[String(args.key)] } : { ok: false as const, reason: "no node" }; }
      return { ok: false as const, reason: `unknown tool ${id}` };
    },
    async snapshot() { return keep(); },
    async restore(token: unknown) { const g = loadGraph(String(token)); ctx.graph.nodes.splice(0, ctx.graph.nodes.length, ...g.nodes); ctx.graph.edges.splice(0, ctx.graph.edges.length, ...g.edges); },
    catalog: { tools: ["get"], testids: ["arm", "estop", "bench-pulse", "bench-stop"] },
  };
}

/** Test hook for the shell criterion VIEWASPECT: the two shared 3D views (Swarm, Stage) mounted in resizable boxes. */
export const viewAspectPanels = () => [swarmViewPanel, createStagePanel()];

/** The LLM panel (shared, from the base): this app only gives its tools, a state summary and a description. Nothing here reaches hardware: no tool arms the output, releases E-STOP or switches Dry run. */
export const assistant = (ctx: { graph(): Graph; history(): ReturnType<typeof createHistory>; registry: Registry }) => {
  const node = (id: string) => ctx.graph().nodes.find((n) => n.id === id);
  const WIRES: Record<string, string> = { E: "bench.a", N: "bench.b", W: "bench.c", S: "bench.d" };
  return {
    help: { en: "nagi: a simulator and controller for thousands of SMA soft-actuator tentacles. A unit has 4 wires (E, N, W, S) and the real board drives ONE wire at a time. Modes: Unit (one tentacle), Install (placement), Show (scenes, music), Live (output; off by default). Output to hardware is never started from here.", ja: "nagi: SMA ソフトアクチュエータの触手（数千本）のシミュレータ兼コントローラ。実機へは送りません。" },
    describe: () => ({ mode: activeWorkspace(), armed: sessionArm.on, estop: (node("show.dmx")?.params as Record<string, number> | undefined)?.estop ?? 0, swarmCount: (node("swarm")?.params as Record<string, number> | undefined)?.count ?? 0 }),
    getDryRun: () => true,
    tools: [
      { id: "nagi.bench.setWire", ja: "Bench の 1 本を動かす", en: "Drive one Bench wire", description: "Set one wire (E, N, W or S) of the Bench unit to a level 0..1. The others go to 0 (the real board drives one wire at a time). Simulation only.",
        schema: { type: "object", properties: { wire: { type: "string", enum: ["E", "N", "W", "S"] }, level: { type: "number", minimum: 0, maximum: 1 } }, required: ["wire", "level"] }, risk: "edit" as const,
        run(a: Record<string, unknown>) { const id = WIRES[String(a.wire)], lv = Number(a.level); if (!id || !Number.isFinite(lv)) return { ok: false as const, reason: "wire must be E, N, W or S, level 0..1" };
          const h = ctx.history(); for (const [w, nid] of Object.entries(WIRES)) if (node(nid)) h.setParam(nid, "value", w === a.wire ? Math.max(0, Math.min(1, lv)) : 0); return { ok: true as const, result: `${a.wire}=${lv}` }; } },
      { id: "nagi.unit.setDesign", ja: "ユニットの構造を決める", en: "Set the unit design", description: "Set the structure of the unit (segment length mm, diameter mm, wire count, bend per segment mm). All tentacles of the show follow. Values are provisional until measured.",
        schema: { type: "object", properties: { segLenMm: { type: "number", minimum: 5, maximum: 300 }, diaMm: { type: "number", minimum: 1, maximum: 30 }, wireCount: { type: "integer", minimum: 2, maximum: 8 }, maxMm: { type: "number", minimum: 0, maximum: 100 } } }, risk: "edit" as const,
        run(a: Record<string, unknown>) { const h = ctx.history(), ids = ctx.graph().nodes.filter((n) => n.type === "actuator.swarm").map((n) => n.id); let k = 0;
          for (const key of ["segLenMm", "diaMm", "wireCount", "maxMm"]) if (typeof a[key] === "number") { for (const id of ids) h.setParam(id, key, a[key]); k++; }
          return k ? { ok: true as const, result: `${k} value(s) set on ${ids.length} node(s)` } : { ok: false as const, reason: "give at least one of segLenMm, diaMm, wireCount, maxMm" }; } },
      { id: "nagi.output.estop", ja: "E-STOP をかける", en: "Engage E-STOP", description: "Engage E-STOP: every unit goes to 0. This only STOPS output; releasing E-STOP is done by a person.",
        schema: { type: "object", properties: {} }, risk: "edit" as const,
        run() { if (!node("show.dmx")) return { ok: false as const, reason: "no output node" }; ctx.history().setParam("show.dmx", "estop", 1); return { ok: true as const, result: "E-STOP engaged" }; } },
    ],
  };
};
