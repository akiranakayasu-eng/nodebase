import { runStopHooks } from "./stopHooks";
import { usePanelPrefs, orderCss, declarePanelBar, panelBar } from "./panelPrefs";
import { ChoiceButton, Fixed, StatusButton } from "./Controls";
import { useLearnCommands } from "./learnCommands";
import { Preferences } from "./Preferences";
import { WorkspaceBar } from "./workspaces";
import { tr, getLang, setLang, useLang } from "./i18n";
import type { createHost } from "../../core/src";
import { layoutPx } from "./theme";
type Host = ReturnType<typeof createHost>;
const modeLabel = (id: "sim" | "device" | "both"): string => (id === "sim" ? tr("シミュレーション", "Simulation") : id === "device" ? tr("実機", "Device") : tr("両方", "Both"));
const MODE_IDS = ["sim", "device", "both"] as const;

/** Japanese label with an English part that is hidden when the window is narrow (the tooltip keeps both). */
/** Short commit of this build, put in at build time by the bundler (vite `define`); "dev" when not defined. */
const L = (ja: string, en: string) => <>{tr(ja, en)}</>;
const LAYOUT_IDS: Record<string, string[]> = { stop: ["header-stop"] };
/** CSS for HeaderOptions.layout: `order` puts the listed items first, in that order (before the free space); each group's first item (except the very first of the bar) gets a wider gap. */
function layoutCss(l: HeaderOptions["layout"], map: Record<string, string[]>): string {
  if (!l) return ""; const m = { ...map, ...LAYOUT_IDS }; const sel = (id: string) => `[data-nb-bar="header"]>:is([data-testid="${id}"],:has(>[data-testid="${id}"]))`; const out: string[] = [];
  (l.order ?? []).forEach((k, i) => (m[k] ?? []).forEach((id) => out.push(`${sel(id)}{order:${i - 1000}}`)));
  const first = (l.order ?? l.groups?.[0] ?? [])[0]; (l.groups ?? []).forEach((g) => { const k = g[0]; if (!k || k === first) return; (m[k] ?? []).forEach((id) => out.push(`${sel(id)}{margin-left:var(--nb-space-3)}`)); });
  return out.join("\n");
}
declarePanelBar("header", { workspace: ["workspace-bar"], mode: ["header-mode"], run: ["header-run"], step: ["header-step"], lang: ["lang-toggle"], theme: ["theme-toggle"] });

/** Top bar: simulation/device/both switch and an always-visible Stop All. */
/** Per-render Header tweaks an app can ask for. Neutral: ids and words only. */
export interface HeaderOptions {
  /** Item ids to leave out for now (the same ids as the panel's settings: "mode", "run", "step" …). Undo / Redo / Open / Save / Group / Ungroup / Preferences / Learn are not Header items: they are in the OS menu (Edit, File, Help, the app menu) and keep their shortcuts. */
  hide?: string[];
  /** Items of `hide` that keep their place (drawn invisible, not clickable, not focusable) so the other buttons do not move when the mode changes. Works for "step". */
  keepSpace?: string[];
  /** Stop all: another label / tooltip, and "plain" instead of the red frame (red is then free for a real emergency stop). The name and look only; what it stops does not change. */
  /** Where the buttons sit (the app's DEFAULT; a user's own order from the UI adjust mode still wins). `order`: item ids from the left, e.g. ["workspace", "stop", "run", "step"] (the workspace bar is the leftmost item unless it is listed); items not listed follow after the free space. `groups`: runs of ids drawn as one cluster (a wider gap before each cluster), e.g. [["stop", "run", "step"]]. Ids: workspace, mode, stop, run, step, lang, theme. Stop all is never hidden, whatever the order. */
  layout?: { order?: string[]; groups?: string[][] };
  stop?: { ja?: string; en?: string; title?: { ja: string; en: string }; variant?: "danger" | "default" };
}
export function TopBar({ options, extra, host, mode, running, onToggle, onStep, theme, onTheme, onStopAll }: { options?: HeaderOptions; extra?: React.ReactNode; onStopAll?(): void; theme?: string; onTheme?(): void; host: Host; mode: "sim" | "device" | "both"; running?: boolean; onToggle?(): void; onStep?(): void }) {
  useLang(); useLearnCommands(); const sh0 = usePanelPrefs("header"); const hidden = options?.hide ?? []; const sh = (id: string) => sh0(id) && !hidden.includes(id); const ph = (id: string) => sh0(id) && hidden.includes(id) && (options?.keepSpace ?? []).includes(id); const hp = (id: string) => (ph(id) ? { "data-placeholder": "", "aria-hidden": true, tabIndex: -1 } : {});
  const btn = { boxSizing: "border-box", height: "var(--nb-ctl-h)", display: "inline-flex", alignItems: "center", padding: "0 var(--nb-space-2)", color: "var(--nb-fg)", background: "transparent", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: 6, cursor: "pointer", whiteSpace: "nowrap" } as const;
  return (
    <div className="nb-topbar" data-nb-bar="header" style={{ display: "flex", flexWrap: "wrap", gap: "var(--nb-space-1)", alignItems: "center", padding: "var(--nb-space-1) var(--nb-space-2)", background: "var(--nb-panel)", borderBottom: "var(--nb-border-w) solid var(--nb-line)" }}>
      <style>{`.nb-topbar [data-placeholder]{visibility:hidden}@media (max-width:${layoutPx.narrow}px){.nb-topbar .nb-demo-label{display:none}}@media (max-width:${layoutPx.narrow}px){.nb-topbar .nb-en{display:none}}${options?.layout?.order?.includes("workspace") ? "" : `[data-nb-bar="header"]>[data-testid="workspace-bar-wrap"]{order:-2}\n`}${layoutCss(options?.layout, panelBar("header"))}
${orderCss("header")}`}</style>
      {sh("workspace") && <WorkspaceBar />}
      <div data-nb-spacer="1" aria-hidden="true" style={{ flex: 1 }} />
      {extra}
      {sh("lang") && <button style={{ ...btn, boxSizing: "border-box", height: "var(--nb-ctl-h)", display: "inline-flex", alignItems: "center", padding: "0 var(--nb-space-2)" }} data-testid="lang-toggle" aria-label="Language / 言語" title="Language / 言語" onClick={() => setLang(getLang() === "ja" ? "en" : "ja")}>{getLang() === "ja" ? "EN" : "JA"}</button>}
      <Preferences theme={theme} onTheme={onTheme} />
      {sh("theme") && onTheme && <button data-testid="theme-toggle" style={btn} onClick={onTheme} title="ライト／ダーク / Light-Dark">{theme === "dark" ? tr("☀ ライト", "☀ Light") : tr("☾ ダーク", "☾ Dark")}</button>}
      {sh("run") && onToggle && <button data-testid="header-run" style={btn} onClick={onToggle} title={tr("実行 / 一時停止", "Run / Pause")}><Fixed all={[L("⏸ 一時停止", "Pause"), L("▶ 実行", "Run")]}>{running ? L("⏸ 一時停止", "Pause") : L("▶ 実行", "Run")}</Fixed></button>}
      {(sh("step") || ph("step")) && onStep && <button {...hp("step")} data-testid="header-step" style={btn} onClick={onStep} title={tr("1 ステップだけ進める", "Advance one step")}>{L("⏭ 1 ステップ", "Step")}</button>}
      {sh("mode") && <ChoiceButton testId="header-mode" value={mode} width="8.5em" title={tr("実行先: 画面だけ・機器だけ・両方", "Run target: screen only, device only, or both")} options={MODE_IDS.map((id) => ({ value: id, label: modeLabel(id) }))} onChange={(v) => host.send({ type: "setMode", mode: v })} />}
      <span data-testid="header-stop" style={{ display: "inline-flex" }}><StatusButton variant={options?.stop?.variant ?? "danger"} title={options?.stop?.title ? tr(options.stop.title.ja, options.stop.title.en) : "すべて止める（シミュレーションと機器） / Stop everything"} onClick={() => { host.send({ type: "stopAll" }); runStopHooks(); onStopAll?.(); }}>{options?.stop?.ja || options?.stop?.en ? L(options.stop.ja ?? options.stop.en ?? "", options.stop.en ?? options.stop.ja ?? "") : L("■ 全停止", "Stop all")}</StatusButton></span>
    </div>
  );
}
