import { useEffect, useRef, useState } from "react";
import { createSession, type Event, type KeyStore, type SessionOptions } from "../../assistant/src";
import { reactPanel } from "./reactPanel";
import { ActionButton, FieldRow, MonoValue, StatusButton, TextField } from "./Controls";
import { tr } from "./i18n";

export interface AssistantPanelOptions extends Omit<SessionOptions, "confirmDevice" | "onEvent"> {
  /** Where the API key is kept (the OS keychain, via the host). Omitted: no key field (the host's transport has its own way). */
  keyStore?: KeyStore;
  /** Whether the transport can reach the API now (the desktop app; false in the web version). */
  available?(): boolean;
  /** The model name to show (read only). */
  modelName?(): string;
  id?: string;
}
type Pending = { call: { toolId: string; ja: string; en: string; args: Record<string, unknown> }; yes(): void; no(): void };

/**
 * The shared assistant panel: a chat with Claude that can use only the tools the app registered. App-neutral.
 * Layout is fixed: status row, conversation (scrolls, new lines at the end), "change waiting" bar (always there), input row.
 * A `device` call opens a confirmation dialog drawn over the panel; nothing real is sent without that yes.
 */
export function assistantPanel(o: AssistantPanelOptions) {
  return reactPanel({ id: o.id ?? "assistant", title: "Assistant", icon: "✦", minSize: { w: 280, h: 240 } }, () => <AssistantView o={o} />);
}

function AssistantView({ o }: { o: AssistantPanelOptions }) {
  const [lines, setLines] = useState<Event[]>([]); const [busy, setBusy] = useState(false), [pending, setPending] = useState(false), [ask, setAsk] = useState<Pending | null>(null);
  const [hasKey, setHasKey] = useState<boolean | null>(null); const [text, setText] = useState(""); const [err, setErr] = useState("");
  const sess = useRef<ReturnType<typeof createSession> | null>(null); const end = useRef<HTMLDivElement>(null);
  if (!sess.current) sess.current = createSession({ ...o, onEvent: (e) => setLines((l) => [...l, e]), confirmDevice: (call) => new Promise<boolean>((res) => setAsk({ call, yes: () => { setAsk(null); res(true); }, no: () => { setAsk(null); res(false); } })) });
  useEffect(() => { void o.keyStore?.has().then(setHasKey); }, []);
  useEffect(() => { end.current?.scrollIntoView?.({ block: "end" }); }, [lines.length]);
  const avail = o.available ? o.available() : true; const connected = avail && (o.keyStore ? hasKey === true : true);
  const send = async () => { const t = text.trim(); if (!t || busy || pending) return; setText(""); setErr(""); setLines((l) => [...l, { kind: "assistant", text: `› ${t}` }]); setBusy(true);
    try { await sess.current!.instruct(t); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); setPending(sess.current!.pending); } };
  const line = (e: Event, i: number) => e.kind === "assistant" ? <div key={i} style={{ whiteSpace: "pre-wrap" }}>{e.text}</div>
    : e.kind === "tool" ? <div key={i} data-testid="assistant-tool" style={{ color: e.outcome === "ran" ? "var(--nb-muted)" : "var(--nb-warn)", fontSize: "var(--nb-font-small)" }}>{e.outcome === "ran" ? "✓" : "✗"} {e.toolId}{e.detail ? ` — ${e.detail}` : ""}</div>
    : <div key={i} style={{ color: "var(--nb-warn)" }}>{tr("上限に達したので止めました", "Stopped at the limit")} ({e.what})</div>;
  return <div data-testid="assistant" style={{ display: "flex", flexDirection: "column", gap: "var(--nb-space-2)", height: "100%", minHeight: 0 }}>
    <FieldRow label={tr("接続", "Connection")} hint={<MonoValue chars={10} align="left">{o.modelName?.() ?? ""}</MonoValue>} hintWidth={11}>
      <StatusButton variant="status" on={connected} testId="assistant-status" labels={[tr("接続済み", "Connected"), tr("未接続", "Not connected")]}>{connected ? tr("接続済み", "Connected") : tr("未接続", "Not connected")}</StatusButton>
    </FieldRow>
    {o.keyStore && <FieldRow label={tr("API キー", "API key")}>
      <TextField secret value="" onCommit={(v) => { if (v) void o.keyStore!.set(v).then(() => setHasKey(true)); }} placeholder={hasKey ? tr("保存済み（入れ直すと置き換え）", "Saved (type to replace)") : tr("キーを入力して Enter", "Enter the key, then press Enter")} testId="assistant-key" ariaLabel="API key" />
      <ActionButton onClick={() => { void o.keyStore!.clear().then(() => setHasKey(false)); }} disabled={!hasKey} testId="assistant-key-clear">{tr("消す", "Remove")}</ActionButton>
    </FieldRow>}
    <div data-testid="assistant-log" style={{ flex: "1 1 0", minHeight: 0, overflow: "auto", display: "flex", flexDirection: "column", gap: "var(--nb-space-1)", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: "var(--nb-radius-sm)", padding: "var(--nb-space-2)" }}>
      {lines.map(line)}{busy && <div style={{ color: "var(--nb-muted)" }}>…</div>}{err && <div role="alert" style={{ color: "var(--nb-warn)" }}>{err}</div>}<div ref={end} />
    </div>
    <div data-testid="assistant-pending" style={{ display: "flex", alignItems: "center", gap: "var(--nb-space-2)", minHeight: "var(--nb-ctl-h)", color: pending ? "var(--nb-fg)" : "var(--nb-muted)" }}>
      <span style={{ flex: "1 1 auto", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{pending ? tr("変更が適用待ちです", "A change is waiting") : tr("適用待ちの変更はありません", "No change waiting")}</span>
      <StatusButton variant="toggle" on={false} disabled={!pending} testId="assistant-keep" onClick={() => { sess.current!.keep(); setPending(false); }}>{tr("適用", "Apply")}</StatusButton>
      <StatusButton variant="default" disabled={!pending} testId="assistant-reject" onClick={() => { sess.current!.reject(); setPending(false); }}>{tr("取り消す", "Reject")}</StatusButton>
    </div>
    <div style={{ display: "flex", gap: "var(--nb-space-2)" }}>
      <input data-testid="assistant-input" value={text} disabled={!connected || busy || pending} placeholder={tr("指示を入力（Enter で送信）", "Type an instruction (Enter to send)")} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); } }}
        style={{ flex: "1 1 auto", minWidth: 0, boxSizing: "border-box", minHeight: "var(--nb-ctl-h)", padding: "0 var(--nb-space-2)", font: "inherit", color: "var(--nb-fg)", background: "var(--nb-panel)", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: "var(--nb-radius-sm)" }} />
      <ActionButton onClick={() => void send()} disabled={!connected || busy || pending || !text.trim()} testId="assistant-send">{tr("送信", "Send")}</ActionButton>
    </div>
    {ask && <div role="alertdialog" data-testid="assistant-confirm" style={{ position: "absolute", left: "var(--nb-space-2)", right: "var(--nb-space-2)", bottom: "var(--nb-space-2)", zIndex: 70, padding: "var(--nb-space-3)", background: "var(--nb-panel)", border: "var(--nb-border-w) solid var(--nb-warn)", borderRadius: "var(--nb-radius)", display: "flex", flexDirection: "column", gap: "var(--nb-space-2)" }}>
      <div style={{ color: "var(--nb-warn)", fontWeight: 600 }}>{tr("実機に影響する操作です", "This affects real equipment")}</div>
      <div>{tr(ask.call.ja, ask.call.en)}</div>
      <pre style={{ margin: 0, fontSize: "var(--nb-font-small)", whiteSpace: "pre-wrap", maxHeight: "8em", overflow: "auto" }}>{JSON.stringify(ask.call.args, null, 1)}</pre>
      <div style={{ display: "flex", gap: "var(--nb-space-2)", justifyContent: "flex-end" }}><ActionButton onClick={ask.no} testId="assistant-confirm-no">{tr("やめる", "Cancel")}</ActionButton><StatusButton variant="danger" onClick={ask.yes} testId="assistant-confirm-yes">{tr("実行する", "Run it")}</StatusButton></div>
    </div>}
  </div>;
}
