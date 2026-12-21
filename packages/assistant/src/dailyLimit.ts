import type { AssistantTransport, TransportReply, TransportRequest } from "./session";

/** Where the day's count is kept (a tiny key-value store: localStorage in a page, a file in the host). */
export interface UsageStore { get(): { day: string; tokens: number } | null; set(v: { day: string; tokens: number }): void }
export interface DailyLimitOptions { /** Tokens (input + output) allowed per local day. */ maxTokens: number; store: UsageStore; today?: () => string }
export class DailyLimitError extends Error { constructor(public used: number, public max: number) { super(`Daily limit reached (${used} of ${max} tokens). It resets tomorrow, or raise the limit in the settings.`); } }
/** Wrap a transport: counts the tokens of each reply and refuses the next request once today's limit is used up. */
export function withDailyLimit(inner: AssistantTransport, o: DailyLimitOptions): AssistantTransport & { used(): number } {
  const today = o.today ?? (() => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; });
  const read = () => { const v = o.store.get(); return v && v.day === today() ? v.tokens : 0; };
  return {
    used: read,
    async send(req: TransportRequest): Promise<TransportReply> {
      const used = read(); if (used >= o.maxTokens) throw new DailyLimitError(used, o.maxTokens);
      const r = await inner.send(req); const add = (r.usage?.input_tokens ?? 0) + (r.usage?.output_tokens ?? 0); o.store.set({ day: today(), tokens: used + add }); return r;
    },
  };
}
