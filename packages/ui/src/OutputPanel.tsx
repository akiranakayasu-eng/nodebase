import { useEffect, useState } from "react";
import { tr, useLang } from "./i18n";
import { ChoiceButton, StatusButton, FieldRow, TextField, MonoValue } from "./Controls";
import { SubTabs } from "./SubTabs";
import { reactPanel } from "./reactPanel";
import { registerLiveCheck } from "./closeGuard";
import type { OutputTarget, OutputField, OutputOption, OutputState } from "./outputModel";

/**
 * Output panel: connection settings and status of the output targets an app registers (one tab per target).
 * Generic: it knows nothing about any device or protocol. Built from the standard parts (FieldRow, TextField, ChoiceButton, StatusButton, MonoValue, SubTabs);
 * fields hidden by `visibleWhen` keep their place, so nothing moves. Safe by default: dry-run and sending off come from the model.
 * The panel only shows and sets; the app's own safety layer stays with the app.
 */
const stateText: Record<OutputState, [string, string]> = { disconnected: ["未接続", "Disconnected"], connecting: ["接続中", "Connecting"], sending: ["送信中", "Sending"], error: ["エラー", "Error"] };
/** dry-run frames are counted but nothing leaves the machine: say so instead of showing the green "Sending". */
const dryText: [string, string] = ["DRY-RUN（送信していません）", "DRY-RUN (nothing is sent)"];

function Field({ t, f }: { t: OutputTarget; f: OutputField }) {
  const [opts, setOpts] = useState<OutputOption[]>([]);
  useEffect(() => { if (f.kind !== "choice" || !f.options) return; let live = true; void Promise.resolve(f.options()).then((o) => { if (live) setOpts(o); }); return () => { live = false; }; }, [f]);
  const v = t.values[f.id]; const shown = !f.visibleWhen || f.visibleWhen(t.values);
  return <div style={{ visibility: shown ? "visible" : "hidden" }} aria-hidden={!shown} data-field={f.id}>
    <FieldRow label={tr(f.ja, f.en)} testId={`out-${t.id}-${f.id}-row`}>
      {f.kind === "choice"
        ? <ChoiceButton testId={`out-${t.id}-${f.id}`} value={String(v ?? "")} options={opts.length ? opts : [{ value: String(v ?? ""), label: String(v ?? "—") }]} onChange={(x) => t.set(f.id, x)} disabled={!shown} />
        : <TextField testId={`out-${t.id}-${f.id}`} mono value={String(v ?? "")} disabled={!shown} invalid={f.kind === "number" && (!Number.isFinite(Number(v)) || (f.min !== undefined && Number(v) < f.min) || (f.max !== undefined && Number(v) > f.max))}
            onCommit={(x) => t.set(f.id, f.kind === "number" ? Number(x) : x)} width={f.kind === "number" ? 8 : 16} />}
    </FieldRow>
  </div>;
}

/** Pinned controls keep their natural width but never grow past the panel (they wrap to the next line first, then get cut with an ellipsis); the rule is by panel width only. */
const item: React.CSSProperties = { minWidth: 0, maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis", flex: "0 1 auto" };
function Target({ t }: { t: OutputTarget }) {
  const [, bump] = useState(0);
  useEffect(() => t.subscribe(() => bump((n) => n + 1)), [t]);
  useLang();
  const dry = t.dryRun && t.state === "sending", st = dry ? dryText : stateText[t.state];
  // Safety first: the connection state (dry-run, output on/off, state, all-zero, errors) is PINNED above and never scrolls away or gets cut off at a small panel size;
  // the settings and the counters scroll below it. Nothing moves when a value changes (fixed row heights, labels sized to the widest text).
  return <div data-testid={`out-${t.id}`} style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
    <div data-testid={`out-${t.id}-pinned`} style={{ display: "flex", flexDirection: "column", gap: "var(--nb-space-2)", padding: "var(--nb-space-2)", flex: "none", borderBottom: "var(--nb-border-w) solid var(--nb-line)" }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--nb-space-2)", alignItems: "center" }}>
    <div style={item}>
      <StatusButton variant="toggle" testId={`out-${t.id}-dry`} on={!t.dryRun} onClick={() => t.setDryRun(!t.dryRun)} labels={[tr("dry-run（送らない）", "Dry-run (not sent)"), tr("実機へ送る", "Sending to hardware")]} title={tr("オフ（dry-run）: 実機へは何も送りません", "Off (dry-run): nothing reaches the hardware")}>{t.dryRun ? tr("dry-run（送らない）", "Dry-run (not sent)") : tr("実機へ送る", "Sending to hardware")}</StatusButton>
    </div>
    <div style={item}>
      <StatusButton variant="toggle" testId={`out-${t.id}-on`} on={t.enabled} onClick={() => t.setEnabled(!t.enabled)} labels={[tr("送信 ON", "Output ON"), tr("送信 OFF", "Output OFF")]}>{t.enabled ? tr("送信 ON", "Output ON") : tr("送信 OFF", "Output OFF")}</StatusButton>
    </div>
    <div style={item} title={tr("状態", "State")}>
      <StatusButton variant="status" on={t.state === "sending" && !t.dryRun} testId={`out-${t.id}-state`} labels={[...Object.values(stateText), dryText].map((s) => tr(s[0], s[1]))}>{tr(st[0], st[1])}</StatusButton>
    </div>
    <div style={item}>
      <StatusButton variant="danger" on testId={`out-${t.id}-zero`} onClick={() => (t.zeroLatched ? t.releaseZero() : t.zero())} labels={[tr("全ゼロ送信", "Send all zero"), tr("全ゼロ保持中（押すと解除）", "Zero held (press to release)")]}
        title={t.zeroLatched ? tr("全チャンネルを 0 に保持中。押すと解除して、アプリの値を送る", "All channels are held at 0. Press to release and send the app's values again") : tr("全チャンネルを 0 にして、解除するまで保持する（弁を閉じる）", "Send all channels at 0 and hold it until released (close the valves)")}>{t.zeroLatched ? tr("全ゼロ保持中（押すと解除）", "Zero held (press to release)") : tr("全ゼロ送信", "Send all zero")}</StatusButton>
    </div>
      </div>
    <div data-testid={`out-${t.id}-error`} style={{ minHeight: "var(--nb-ctl-h)", color: "var(--nb-warn)", fontSize: "var(--nb-font-small)", overflow: "hidden" }}>{t.error ?? ""}</div>
    </div>
    <div data-testid={`out-${t.id}-scroll`} style={{ display: "flex", flexDirection: "column", gap: "var(--nb-space-2)", padding: "var(--nb-space-2)", flex: 1, minHeight: 0, overflowY: "auto" }}>
    {t.fields.map((f) => <Field key={f.id} t={t} f={f} />)}
    <FieldRow label={tr("送信数", "Sent")}><MonoValue chars={8} testId={`out-${t.id}-sent`}>{t.stats.sent}</MonoValue></FieldRow>
    <FieldRow label={tr("失敗数", "Failed")}><MonoValue chars={8} testId={`out-${t.id}-failed`}>{t.stats.failed}</MonoValue></FieldRow>
    <FieldRow label={tr("実効 fps", "Actual fps")}><MonoValue chars={8} testId={`out-${t.id}-fps`}>{t.stats.fps}</MonoValue></FieldRow>
    </div>
  </div>;
}

export function OutputView({ targets }: { targets: OutputTarget[] }) {
  const [cur, setCur] = useState(targets[0]?.id ?? "");
  if (!targets.length) return <div style={{ padding: "var(--nb-space-2)", color: "var(--nb-muted)" }}>{tr("出力先がありません", "No output targets")}</div>;
  const t = targets.find((x) => x.id === cur) ?? targets[0];
  return <div style={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0 }}>
    <SubTabs testId="out-tabs" tabs={targets.map((x) => ({ id: x.id, ja: x.ja, en: x.en }))} value={t.id} onChange={setCur} storageKey="nb-output-tab" />
    <Target key={t.id} t={t} />
  </div>;
}

/** The registered panel (one kind only). The app passes its targets: `plugin.register(host) { host.registerPanel(makeOutputPanel(targets)); }` */
export function makeOutputPanel(targets: OutputTarget[]) {
  registerLiveCheck(() => targets.some((t) => t.enabled && !t.dryRun)); // quitting while this is live asks first
  return reactPanel({ id: "nodebase.output", title: "Output", icon: "⇥", minSize: { w: 240, h: 200 } }, () => <OutputView targets={targets} />);
}
