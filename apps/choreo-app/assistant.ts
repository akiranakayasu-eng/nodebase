// Choreo Scope's side of the shared LLM panel: only its own read tools, a state summary and a short description. The base (installAssistant) supplies the panel, graph tools, key store, limit and confirmation.
// Choreo Scope 側の LLM 連携: アプリ固有の「見る」道具・状態の要約・説明だけを渡す。実機へ出す道具は無い（OSC 出力は未接続）ので device の道具は登録しない。
import type { Graph, Plugin, Registry } from "../../packages/core/src";
import type { createHistory } from "../../packages/core/src";
import { installAssistant } from "../../packages/ui/src";
import { choreoState, duration, setCursor, valueAt } from "../../packages/choreo/src";
import { FEATURES } from "../../packages/choreo/src";

/** The document and its undo history as the shell's App creates them (set by `track`, read lazily when the panel acts). */
export const live: { graph?: Graph; history?: ReturnType<typeof createHistory> } = {};
export const track = (g: Graph, h: ReturnType<typeof createHistory>): void => { live.graph = g; live.history = h; };

const round = (v: number): number | null => (Number.isFinite(v) ? Math.round(v * 1000) / 1000 : null);
/** Summary of the loaded takes (no raw frames; at most 8 KB is shown to Claude anyway). `origin` tells synthetic test data from recordings. */
export function describeChoreo(): unknown {
  const s = choreoState();
  return { takes: s.takes.map((t) => ({ name: t.name, origin: t.origin, seconds: round(t.t[t.t.length - 1] ?? 0), frames: t.frames.length, traces: Object.keys(t.traces) })), cursorSeconds: round(s.cursor), durationSeconds: round(duration()), room: s.room ?? "not set (wall values are NaN, never guessed)", features: FEATURES.map((f) => ({ id: f.id, unit: f.unit, basis: f.basis })), error: s.error || undefined };
}

export function installChoreoAssistant(host: Registry, getDryRun: () => boolean) {
  const { panel } = installAssistant({
    graph: () => live.graph ?? ({ schemaVersion: 1, plugins: [], nodes: [], edges: [], groups: [], assets: [] } as Graph),
    history: () => live.history as ReturnType<typeof createHistory>, registry: host, getDryRun, describe: describeChoreo,
    help: { en: "Choreo Scope analyses recorded takes of a dancer in a room: five geometric space-relation features over time (distance to the nearest wall, floor area covered, distance to the nearest other person, height of the body centre, reach). Values are geometry only; there are no good/bad thresholds. Wall values are NaN until the room size is set. Use app.describe for the loaded takes. Tools: choreo.valuesAt reads feature values at a time; choreo.setCursor moves the playhead.",
      ja: "Choreo Scope は、部屋の中の踊り手の記録（テイク）から、壁・床の占有・相手との距離・高さ・広がりを時間軸で解析します。値は幾何だけで、良し悪しの基準はありません。" },
    tools: [
      { id: "choreo.valuesAt", ja: "時刻の特徴量を読む", en: "Read features at a time", description: "Feature values of every loaded take at a time in seconds (default: the playhead). NaN is returned as null.", schema: { type: "object", properties: { seconds: { type: "number" } }, required: [] }, risk: "read",
        run: (a: { seconds?: number }) => { const s = choreoState(); const t = typeof a.seconds === "number" ? a.seconds : s.cursor; return { ok: true, result: { seconds: t, takes: s.takes.map((k) => ({ name: k.name, values: Object.fromEntries(Object.keys(k.traces).map((key) => [key, round(valueAt(k, key, t))])) })) } }; } },
      { id: "choreo.setCursor", ja: "再生位置を動かす", en: "Move the playhead", description: "Move the playhead to a time in seconds (view only; changes no data).", schema: { type: "object", properties: { seconds: { type: "number" } }, required: ["seconds"] }, risk: "read",
        run: (a: { seconds: number }) => { if (typeof a.seconds !== "number" || !Number.isFinite(a.seconds)) return { ok: false, reason: "seconds must be a number" }; setCursor(a.seconds); return { ok: true, result: { cursor: choreoState().cursor } }; } },
    ],
  });
  return panel;
}

export const assistantPlugin = (getDryRun: () => boolean): Plugin => ({ id: "app.choreo.assistant", version: "0.1.0", name: "Choreo Scope assistant", description: "LLM panel with Choreo Scope's read tools.", register(host) { host.registerPanel(installChoreoAssistant(host as unknown as Registry, getDryRun)); } });
