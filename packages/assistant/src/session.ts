import { type AssistantTool, type ToolRegistry, validateArgs } from "./tools";

/** Messages in the Claude API shape (the parts this package uses). */
export type Block = { type: "text"; text: string } | { type: "tool_use"; id: string; name: string; input: Record<string, unknown> } | { type: "tool_result"; tool_use_id: string; content: string; is_error?: boolean };
export interface Message { role: "user" | "assistant"; content: string | Block[] }
export interface TransportRequest { system: string; messages: Message[]; tools: ReturnType<ToolRegistry["toApi"]> }
export interface TransportReply { content: Block[]; stop_reason: "end_turn" | "tool_use" | "max_tokens" | "stop_sequence" | string; usage?: { input_tokens: number; output_tokens: number } }
/**
 * The only thing that talks to the Claude API, and the only holder of the API key (the Electron main process, in the desktop app).
 * This package never sees the key. A test passes a fake.
 */
export interface AssistantTransport { send(req: TransportRequest): Promise<TransportReply> }

/** One thing that happened while an instruction ran, for the panel to show. */
export type Event =
  | { kind: "assistant"; text: string }
  | { kind: "tool"; toolId: string; risk: AssistantTool["risk"]; args: Record<string, unknown>; outcome: "ran" | "refused" | "denied" | "invalid" | "unknown" | "failed"; detail?: string }
  | { kind: "limit"; what: "tool-calls" | "turns" };

export interface SessionOptions {
  registry: ToolRegistry; transport: AssistantTransport;
  /** The app's undo grouping: all edits of one instruction are one undo step (`history.batch(label, fn)` of @nodebase/core). */
  batch<T>(label: string, fn: () => Promise<T>): Promise<T>;
  /** Undo the last step of `batch` (used to reject a pending change). */
  undo(): void;
  /** A person's yes for one `device` call. No function given = always no. */
  confirmDevice?(call: { toolId: string; ja: string; en: string; args: Record<string, unknown> }): Promise<boolean>;
  /** The app's dry-run switch. The session never changes it. */
  getDryRun(): boolean;
  /** "preview": edits are applied tentatively and wait for `keep()` or `reject()`; "auto": kept at once (Undo is still one step). */
  mode?: () => "preview" | "auto";
  system?: string;
  limits?: { toolCallsPerInstruction?: number; turnsPerInstruction?: number };
  onEvent?(e: Event): void;
}

export const DEFAULT_SYSTEM = "You operate an application only through the tools you are given. Use them to carry out the person's instruction, then say briefly what you did. If a tool is refused or fails, say why; do not try to get around it. Never ask for or repeat secrets.";

export function createSession(o: SessionOptions) {
  const messages: Message[] = [];
  const events: Event[] = [];
  let pending = false;
  const emit = (e: Event) => { events.push(e); o.onEvent?.(e); };
  const maxCalls = o.limits?.toolCallsPerInstruction ?? 25, maxTurns = o.limits?.turnsPerInstruction ?? 12;

  async function runTool(use: Extract<Block, { type: "tool_use" }>): Promise<{ content: string; is_error?: boolean; edited: boolean }> {
    const tool = o.registry.get(use.name);
    if (!tool) { emit({ kind: "tool", toolId: use.name, risk: "read", args: use.input, outcome: "unknown", detail: "not registered" }); return { content: `refused: no such tool "${use.name}"`, is_error: true, edited: false }; }
    const problems = validateArgs(tool.schema, use.input);
    if (problems.length) { emit({ kind: "tool", toolId: tool.id, risk: tool.risk, args: use.input, outcome: "invalid", detail: problems.join("; ") }); return { content: `invalid arguments: ${problems.join("; ")}`, is_error: true, edited: false }; }
    if (tool.risk === "device") {
      const ok = o.confirmDevice ? await o.confirmDevice({ toolId: tool.id, ja: tool.ja, en: tool.en, args: use.input }) : false;
      if (!ok) { emit({ kind: "tool", toolId: tool.id, risk: "device", args: use.input, outcome: "denied", detail: "a person did not confirm" }); return { content: "denied: a person did not confirm this action", is_error: true, edited: false }; }
    }
    try {
      const r = await tool.run(use.input, { dryRun: o.getDryRun() });
      if (!r.ok) { emit({ kind: "tool", toolId: tool.id, risk: tool.risk, args: use.input, outcome: "refused", detail: r.reason }); return { content: `refused: ${r.reason}`, is_error: true, edited: false }; }
      emit({ kind: "tool", toolId: tool.id, risk: tool.risk, args: use.input, outcome: "ran" });
      return { content: JSON.stringify(r.result ?? "ok"), edited: tool.risk !== "read" };
    } catch (e) { const d = e instanceof Error ? e.message : String(e); emit({ kind: "tool", toolId: tool.id, risk: tool.risk, args: use.input, outcome: "failed", detail: d }); return { content: `failed: ${d}`, is_error: true, edited: false }; }
  }

  return {
    messages, events,
    get pending() { return pending; },
    /** One instruction. All edits it makes are one undo step. Resolves when Claude is done (or a limit is hit). */
    async instruct(text: string): Promise<{ edited: boolean }> {
      if (pending) throw new Error("a change is waiting to be kept or rejected");
      messages.push({ role: "user", content: text });
      let calls = 0, edited = false;
      await o.batch(`Assistant: ${text.slice(0, 40)}`, async () => {
        for (let turn = 0; turn < maxTurns; turn++) {
          const reply = await o.transport.send({ system: o.system ?? DEFAULT_SYSTEM, messages, tools: o.registry.toApi() });
          messages.push({ role: "assistant", content: reply.content });
          for (const b of reply.content) if (b.type === "text" && b.text) emit({ kind: "assistant", text: b.text });
          const uses = reply.content.filter((b): b is Extract<Block, { type: "tool_use" }> => b.type === "tool_use");
          if (!uses.length) return;
          const results: Block[] = [];
          for (const u of uses) {
            if (++calls > maxCalls) { emit({ kind: "limit", what: "tool-calls" }); results.push({ type: "tool_result", tool_use_id: u.id, content: "refused: too many tool calls in one instruction", is_error: true }); continue; }
            const r = await runTool(u); edited ||= r.edited;
            results.push({ type: "tool_result", tool_use_id: u.id, content: r.content, ...(r.is_error ? { is_error: true } : {}) });
          }
          messages.push({ role: "user", content: results });
          if (calls > maxCalls) return;
        }
        emit({ kind: "limit", what: "turns" });
      });
      if (edited && (o.mode?.() ?? "preview") === "preview") pending = true;
      return { edited };
    },
    /** Keep the tentative change. */
    keep() { pending = false; },
    /** Reject the tentative change: undo the instruction's one step. */
    reject() { if (pending) { o.undo(); pending = false; } },
  };
}
export type Session = ReturnType<typeof createSession>;

/** Replaces every secret in `text` by a mask. Use on anything that is logged or saved. */
export function redact(text: string, secrets: string[]): string { let t = text; for (const s of secrets) if (s.length >= 6) t = t.split(s).join("••••"); return t.replace(/sk-ant-[A-Za-z0-9_-]{8,}/g, "sk-ant-••••"); }

/** A conversation file: separate from the graph. Tool results are kept, the key never is (it is never in `messages`). */
export function serializeConversation(messages: Message[]): string { return JSON.stringify({ version: 1, messages }, null, 1); }
export function parseConversation(json: string): Message[] { const o = JSON.parse(json) as { version?: number; messages?: Message[] }; if (o.version !== 1 || !Array.isArray(o.messages)) throw new Error("not a conversation file (version 1)"); return o.messages; }
