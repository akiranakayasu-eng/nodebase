import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import type { PanelDef } from "../../core/src";
import { tr, useLang } from "./i18n";
import { ActionButton, ToggleButton, ChoiceButton, StatusButton } from "./Controls";
import { SubTabs } from "./SubTabs";
import type { OutputTarget, OutputField, OutputOption, OutputState } from "./outputModel";

/**
 * Output panel: connection settings and status of the output targets an app registers (one tab per target).
 * Generic: it knows nothing about any device or protocol. Rows never change height or move (fields hidden by `visibleWhen` keep their place).
 * Safe by default: dry-run and sending off come from the model. The panel only shows and sets; the app's own safety layer stays with the app.
 */
const stateText: Record<OutputState, [string, string]> = { disconnected: ["未接続", "Disconnected"], connecting: ["接続中", "Connecting"], sending: ["送信中", "Sending"], error: ["エラー", "Error"] };
const row: React.CSSProperties = { display: "flex", alignItems: "center", gap: "var(--nb-space-2)", minHeight: "var(--nb-ctl-h)" };
const label: React.CSSProperties = { flex: "0 0 9rem", color: "var(--nb-muted)", fontSize: "var(--nb-font-small)" };
const input: React.CSSProperties = { boxSizing: "border-box", minHeight: "var(--nb-ctl-h)", minWidth: 0, flex: "1 1 auto", font: "inherit", padding: "0 var(--nb-space-2)", color: "var(--nb-fg)", background: "var(--nb-panel)", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: "var(--nb-radius-sm)" };

function Field({ t, f }: { t: OutputTarget; f: OutputField }) {
  const [opts, setOpts] = useState<OutputOption[]>([]);
  useEffect(() => { if (f.kind !== "choice" || !f.options) return; let live = true; void Promise.resolve(f.options()).then((o) => { if (live) setOpts(o); }); return () => { live = false; }; }, [f]);
  const v = t.values[f.id];
  const shown = !f.visibleWhen || f.visibleWhen(t.values);
  return <div style={{ ...row, visibility: shown ? "visible" : "hidden" }} data-field={f.id} aria-hidden={!shown}>
    <span style={label}>{tr(f.ja, f.en)}</span>
    {f.kind === "choice"
      ? <ChoiceButton testId={`out-${t.id}-${f.id}`} value={String(v ?? "")} options={opts.length ? opts : [{ value: String(v ?? ""), label: String(v ?? "—") }]} onChange={(x) => t.set(f.id, x)} disabled={!shown} />
      : <input data-testid={`out-${t.id}-${f.id}`} style={input} type={f.kind === "number" ? "number" : "text"} min={f.min} max={f.max} value={String(v ?? "")} disabled={!shown}
          onChange={(e) => t.set(f.id, f.kind === "number" ? Number(e.target.value) : e.target.value)} />}
  </div>;
}

function Target({ t }: { t: OutputTarget }) {
  const [, bump] = useState(0);
  useEffect(() => t.subscribe(() => bump((n) => n + 1)), [t]);
  useLang();
  const st = stateText[t.state];
  return <div data-testid={`out-${t.id}`} style={{ display: "flex", flexDirection: "column", gap: "var(--nb-space-2)", padding: "var(--nb-space-2)" }}>
    {t.fields.map((f) => <Field key={f.id} t={t} f={f} />)}
    <div style={row}>
      <ToggleButton testId={`out-${t.id}-dry`} on={!t.dryRun} onToggle={() => t.setDryRun(!t.dryRun)} title={tr("オフ（dry-run）: 実機へは何も送りません", "Off (dry-run): nothing reaches the hardware")}>{t.dryRun ? tr("実機へ送らない（dry-run）", "Not sending to hardware (dry-run)") : tr("実機へ送る", "Sending to hardware")}</ToggleButton>
      <ToggleButton testId={`out-${t.id}-on`} on={t.enabled} onToggle={() => t.setEnabled(!t.enabled)}>{t.enabled ? tr("送信 ON", "Output ON") : tr("送信 OFF", "Output OFF")}</ToggleButton>
    </div>
    <div style={row}>
      <StatusButton variant="status" on={t.state === "sending"} testId={`out-${t.id}-state`} labels={Object.values(stateText).map((s) => tr(s[0], s[1]))}>{tr(st[0], st[1])}</StatusButton>
      <span data-testid={`out-${t.id}-stats`} style={{ color: "var(--nb-muted)", fontSize: "var(--nb-font-small)", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{tr("送信", "sent")} {t.stats.sent} · {tr("失敗", "failed")} {t.stats.failed} · {t.stats.fps} fps</span>
    </div>
    <div style={{ ...row, minHeight: "calc(var(--nb-ctl-h) * 1)", color: "var(--nb-warn)", fontSize: "var(--nb-font-small)", overflow: "hidden" }} data-testid={`out-${t.id}-error`}>{t.error ?? ""}</div>
    <div style={row}><ActionButton testId={`out-${t.id}-zero`} onClick={() => t.zero()} title={tr("全チャンネルを 0 にして送る（弁を閉じる）", "Send all channels at 0 (close the valves)")}>{tr("全ゼロ送信", "Send all zero")}</ActionButton></div>
  </div>;
}

export function OutputView({ targets }: { targets: OutputTarget[] }) {
  const [cur, setCur] = useState(targets[0]?.id ?? "");
  if (!targets.length) return <div style={{ padding: "var(--nb-space-2)", color: "var(--nb-muted)" }}>{tr("出力先がありません", "No output targets")}</div>;
  const t = targets.find((x) => x.id === cur) ?? targets[0];
  return <div>
    <SubTabs testId="out-tabs" tabs={targets.map((x) => ({ id: x.id, ja: x.ja, en: x.en }))} value={t.id} onChange={setCur} storageKey="nb-output-tab" />
    <Target key={t.id} t={t} />
  </div>;
}

/** The registered panel (one kind only). The app passes its targets: `plugin.register(host) { host.registerPanel(makeOutputPanel(targets)); }` */
export function makeOutputPanel(targets: OutputTarget[]): PanelDef {
  return {
    id: "nodebase.output", title: "Output", icon: "⇥", slot: "side", minSize: { w: 240, h: 200 },
    mount(container) {
      const root = createRoot(container as unknown as HTMLElement);
      root.render(<OutputView targets={targets} />);
      return () => root.unmount();
    },
  };
}
