import type { AssistantTransport, TransportReply, TransportRequest } from "./session";
import { redact } from "./session";

export interface AnthropicTransportOptions {
  /** Reads the key when a request is made (from the OS keychain). Called in the host's trusted process only; the key is never kept or returned. */
  getKey(): Promise<string | null>;
  model?: string; maxTokens?: number; baseUrl?: string;
  /** `fetch`, so a test (or the host) can supply its own. */
  fetch?: (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown>; text(): Promise<string> }>;
}

/**
 * Talks to the Claude Messages API. Run it in the host's trusted process (the Electron main process), never in the page: the key goes only into the request header,
 * and every error text is redacted before it leaves this function.
 */
export function createAnthropicTransport(o: AnthropicTransportOptions): AssistantTransport {
  const f = o.fetch ?? ((url, init) => (globalThis as unknown as { fetch: NonNullable<AnthropicTransportOptions["fetch"]> }).fetch(url, init));
  return {
    async send(req: TransportRequest): Promise<TransportReply> {
      const key = await o.getKey(); if (!key) throw new Error("No API key is set");
      let res; try { res = await f(`${o.baseUrl ?? "https://api.anthropic.com"}/v1/messages`, { method: "POST", headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" }, body: JSON.stringify({ model: o.model ?? "claude-sonnet-5-5", max_tokens: o.maxTokens ?? 4096, system: req.system, messages: req.messages, tools: req.tools }) }); }
      catch (e) { throw new Error(redact(`Could not reach the Claude API: ${e instanceof Error ? e.message : String(e)}`, [key])); }
      if (!res.ok) { const t = await res.text().catch(() => ""); throw new Error(redact(`Claude API error ${res.status}: ${t.slice(0, 300)}`, [key])); }
      const j = (await res.json()) as TransportReply; return { content: j.content, stop_reason: j.stop_reason, usage: j.usage };
    },
  };
}
