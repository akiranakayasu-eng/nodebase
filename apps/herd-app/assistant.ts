// LLM panel for Herd Studio. The base (installAssistant) gives the panel, the standard graph tools, the key store, the daily limit and undo grouping;
// this file only registers this app's own tools, a state summary and a description (plugin data). No hardware exists in this app, so no tool is `device`.
import type { Graph, Plugin, Registry } from "../../packages/core/src";
import type { AssistantTool } from "../../packages/assistant/src";
import { installAssistant } from "../../packages/ui/src";
import { PARAM_INFO, provenanceLabel, provenanceSummary } from "../../packages/herd/src";

type History = ReturnType<typeof import("../../packages/core/src").createHistory>;
/** Live objects the shell hands to makeHost; the panel reads them lazily. */
export const assistantRefs: { graph: Graph | null; history: History | null } = { graph: null, history: null };

const clamp01 = (v: unknown) => Math.max(0, Math.min(1, Number(v)));
export const herdTools: AssistantTool[] = [
  { id: "herd.provenance", ja: "数値の出典を見る", en: "Show where the numbers come from", risk: "read",
    description: "List every brain parameter with its default, unit and source state: single-source (unverified), range-only, or unsourced (出典なし). Never describe an unsourced value as measured or verified.",
    schema: { type: "object", properties: {} },
    run: () => ({ ok: true, result: PARAM_INFO.map((p) => ({ name: p.name, default: p.default, unit: p.unit, status: p.status, label: provenanceLabel(p.name), note: p.note })) }) },
  { id: "herd.setViewer", ja: "来場者を動かす", en: "Move the viewer", risk: "edit",
    description: "Move the viewer to (x, y) in the unit world (0..1, y up). The herd reacts according to its perception range and mood.",
    schema: { type: "object", properties: { x: { type: "number", minimum: 0, maximum: 1 }, y: { type: "number", minimum: 0, maximum: 1 } }, required: ["x", "y"] },
    run(a) {
      const g = assistantRefs.graph; const vx = g?.nodes.find((n) => n.id === "herd.vx"), vy = g?.nodes.find((n) => n.id === "herd.vy");
      if (!vx || !vy) return { ok: false, reason: "viewer nodes herd.vx / herd.vy not found" };
      vx.params.value = clamp01(a.x); vy.params.value = clamp01(a.y); return { ok: true, result: { x: vx.params.value, y: vy.params.value } };
    } },
];

export const herdAssistantPlugin: Plugin = {
  id: "app.herd-assistant", version: "1.0.0", name: "Assistant (Claude)", description: "Chat with Claude to operate Herd Studio.", requires: ["herd"],
  register(host) {
    const reg = host as unknown as Registry;
    reg.registerPanel(installAssistant({
      graph: () => assistantRefs.graph!, history: () => assistantRefs.history!, registry: reg, getDryRun: () => true, tools: herdTools,
      describe: () => ({ app: "Herd Studio", brainNodes: assistantRefs.graph?.nodes.filter((n) => n.type.startsWith("herd.")).map((n) => ({ id: n.id, type: n.type, params: n.params })), sources: provenanceSummary() }),
      help: { en: "Herd Studio designs and observes a herd 'brain' (perception -> mood -> action). Node herd.brain takes viewer positions (herd.vx, herd.vy) and outputs per-individual drive/mood/position. Most numbers have NO SOURCE and are shown as such; use herd.provenance before claiming any value is measured. There is no hardware in this app.", ja: "Herd Studio は群れの『脳』（知覚→気分→行動）を設計して観察するアプリです。出典のない数値は「出典なし」と答えます。" },
    }).panel);
  },
};
