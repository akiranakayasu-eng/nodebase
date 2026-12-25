// installAssistant: the one call an app makes to get the LLM panel. The app gives its own tools, a state summary and a short description (all plugin data);
// the base adds the standard graph tools, the key store and Claude transport of the desktop shell, the daily limit, the one-undo-step grouping and the confirmation for equipment.
// アプリが呼ぶ 1 行。アプリは自分の道具・状態の要約・説明を渡すだけ。基盤が標準の道具・鍵と通信・1 日の上限・取り消し 1 回・実機の確認を付ける。アプリ名は基盤に入れない。
import { createToolRegistry, registerStandardTools, registerDescribeTool, withDailyLimit, DEFAULT_SYSTEM, type AssistantTool, type AssistantTransport, type KeyStore, type TransportReply, type TransportRequest } from "../../assistant/src";
import type { createHistory, Graph, Registry } from "../../core/src";
import { assistantPanel } from "./AssistantPanel";

/** What the desktop shell offers (preload `nodebaseAssistant`): the key lives in the OS keychain and the request is made in the main process; the page never holds the key. */
export interface AssistantBridge { send(req: TransportRequest): Promise<TransportReply>; hasKey(): Promise<boolean>; setKey(k: string): Promise<void>; clearKey(): Promise<void>; model?(): Promise<string> }
const bridge = (): AssistantBridge | undefined => (globalThis as unknown as { nodebaseAssistant?: AssistantBridge }).nodebaseAssistant;

export interface InstallAssistantOptions {
  graph(): Graph; history(): ReturnType<typeof createHistory>; registry: Registry;
  /** The app's own tools (its operations). `risk: "device"` ones are confirmed by a person every time. */
  tools?: AssistantTool[];
  /** A summary of the app's state as JSON (modes, what is selected …). Claude reads it through the `app.describe` tool, scrubbed and cut at 8 KB. */
  describe?(): unknown;
  /** A short description of the app for Claude (what it is, what the tools mean). English is best; `ja` is shown to the person. */
  help?: { ja?: string; en: string };
  /** The app's dry-run switch (Claude cannot change it). */
  getDryRun(): boolean;
  /** "preview" (default): edits wait for Keep / Reject; "auto": kept at once. */
  mode?(): "preview" | "auto";
  /** Leave out the standard graph tools (an app that must not let Claude edit the graph directly). */
  standardTools?: false;
  /** Tokens allowed per day (default 200 000). */
  dailyTokens?: number;
  /** Panel id (default "assistant"). */
  id?: string;
}

const USAGE_KEY = "nodebase-assistant-usage";
const store = { get: () => { try { const v = JSON.parse(localStorage.getItem(USAGE_KEY) ?? "null"); return v && typeof v.day === "string" && typeof v.tokens === "number" ? v : null; } catch { return null; } }, set: (v: { day: string; tokens: number }) => { try { localStorage.setItem(USAGE_KEY, JSON.stringify(v)); } catch { /* private mode */ } } };

/** Build the panel. Register it like any panel: `registry.registerPanel(installAssistant({ … }).panel)`. Without the desktop shell's bridge the panel shows "not available" (the web build). */
export function installAssistant(o: InstallAssistantOptions) {
  const reg = createToolRegistry();
  if (o.standardTools !== false) registerStandardTools(reg, { graph: o.graph, history: o.history, hasNodeType: (t) => o.registry.nodeTypes.has(t) });
  if (o.describe) registerDescribeTool(reg, o.describe);
  for (const t of o.tools ?? []) reg.register(t);
  const b = bridge();
  const inner: AssistantTransport = { send: (req) => { const x = bridge(); if (!x) throw new Error("The assistant is not available in this build"); return x.send(req); } };
  const transport = withDailyLimit(inner, { maxTokens: o.dailyTokens ?? 200_000, store });
  const keyStore: KeyStore | undefined = b ? { has: () => bridge()!.hasKey(), set: (k) => bridge()!.setKey(k), clear: () => bridge()!.clearKey() } : undefined;
  const system = o.help?.en ? `${DEFAULT_SYSTEM}\n\nAbout this app:\n${o.help.en}` : undefined;
  const panel = assistantPanel({ id: o.id, registry: reg, transport, keyStore, available: () => !!bridge(), mode: o.mode ?? (() => "preview"), getDryRun: o.getDryRun, system,
    batch: (l, f) => o.history().batchAsync(l, f), undo: () => o.history().undo(), modelName: () => "claude-sonnet-5-5" });
  return { panel, registry: reg, transport };
}
