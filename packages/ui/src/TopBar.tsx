import { runStopHooks } from "./stopHooks";
import { usePanelPrefs, orderCss, declarePanelBar } from "./panelPrefs";
import { Fixed, StatusButton } from "./Controls";
import { Preferences } from "./Preferences";
import { DemoButton } from "./DemoButton";
import { WorkspaceBar } from "./workspaces";
import { tr, getLang, setLang, useLang } from "./i18n";
import type { createHost } from "../../core/src";
import { layoutPx } from "./theme";
type Host = ReturnType<typeof createHost>;
const modes: { id: "sim" | "device" | "both"; label: string; tip: string }[] = [{ id: "sim", label: "シミュレーション / Simulation", tip: "シミュレーション: 画面の中だけで動かす / Run on screen only" }, { id: "device", label: "実機 / Device", tip: "実機: つないだ機器だけを動かす / Drive the connected device only" }, { id: "both", label: "両方 / Both", tip: "両方: 画面と機器を同時に動かす / Screen and device together" }];

/** Japanese label with an English part that is hidden when the window is narrow (the tooltip keeps both). */
/** Short commit of this build, put in at build time by the bundler (vite `define`); "dev" when not defined. */
const L = (ja: string, en: string) => <>{tr(ja, en)}</>;
declarePanelBar("header", { workspace: ["workspace-bar"], mode: ["header-mode-sim", "header-mode-device", "header-mode-both"], undo: ["header-undo"], redo: ["header-redo"], run: ["header-run"], step: ["header-step"], lang: ["lang-toggle"], prefs: ["prefs-open"], theme: ["theme-toggle"], open: ["header-open"], save: ["header-save"], group: ["group"], ungroup: ["ungroup"], demo: ["header-demo"] });

/** Top bar: simulation/device/both switch and an always-visible Stop All. */
/** Per-render Header tweaks an app can ask for. Neutral: ids and words only. */
export interface HeaderOptions {
  /** Item ids to leave out for now (the same ids as the panel's settings: "mode", "undo", "run", "group", "ungroup", "save" …). */
  hide?: string[];
  /** Stop all: another label / tooltip, and "plain" instead of the red frame (red is then free for a real emergency stop). The name and look only; what it stops does not change. */
  stop?: { ja?: string; en?: string; title?: { ja: string; en: string }; variant?: "danger" | "default" };
}
export function TopBar({ options, onUndo, onRedo, extra, host, mode, onSave, onOpen, running, onToggle, onStep, theme, onTheme, onGroup, canGroup, onUngroup, canUngroup, onStopAll, canUndo, canRedo }: { canUndo?: boolean; canRedo?: boolean; options?: HeaderOptions; onUndo?(): void; onRedo?(): void; extra?: React.ReactNode; onStopAll?(): void; onGroup?(): void; canGroup?: boolean; onUngroup?(): void; canUngroup?: boolean; theme?: string; onTheme?(): void; host: Host; mode: "sim" | "device" | "both"; onSave?(): void; onOpen?(): void; running?: boolean; onToggle?(): void; onStep?(): void }) {
  useLang(); const sh0 = usePanelPrefs("header"); const hidden = options?.hide ?? []; const sh = (id: string) => sh0(id) && !hidden.includes(id);
  const btn = { boxSizing: "border-box", height: "var(--nb-ctl-h)", display: "inline-flex", alignItems: "center", padding: "0 var(--nb-space-2)", color: "var(--nb-fg)", background: "transparent", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: 6, cursor: "pointer", whiteSpace: "nowrap" } as const;
  return (
    <div className="nb-topbar" data-nb-bar="header" style={{ display: "flex", flexWrap: "wrap", gap: "var(--nb-space-1)", alignItems: "center", padding: "var(--nb-space-1) var(--nb-space-2)", background: "var(--nb-panel)", borderBottom: "var(--nb-border-w) solid var(--nb-line)" }}>
      <style>{`@media (max-width:${layoutPx.narrow}px){.nb-topbar .nb-en{display:none}}${orderCss("header")}`}</style>
      {sh("mode") && modes.map((m) => <StatusButton key={m.id} variant="toggle" on={mode === m.id} testId={`header-mode-${m.id}`} title={m.tip} onClick={() => host.send({ type: "setMode", mode: m.id })}>{m.label}</StatusButton>)}
      {sh("workspace") && <WorkspaceBar />}
      {sh("undo") && onUndo && <button data-testid="header-undo" aria-label="元に戻す / Undo" title="元に戻す / Undo (Ctrl+Z)" onClick={onUndo} disabled={canUndo === false} style={canUndo === false ? { ...btn, opacity: 0.4 } : btn}>↶</button>}
      {sh("redo") && onRedo && <button data-testid="header-redo" aria-label="やり直す / Redo" title="やり直す / Redo (Ctrl+Shift+Z)" onClick={onRedo} disabled={canRedo === false} style={canRedo === false ? { ...btn, opacity: 0.4 } : btn}>↷</button>}
      {sh("run") && onToggle && <button data-testid="header-run" style={btn} onClick={onToggle} title={tr("実行 / 一時停止", "Run / Pause")}><Fixed all={[L("⏸ 一時停止", "Pause"), L("▶ 実行", "Run")]}>{running ? L("⏸ 一時停止", "Pause") : L("▶ 実行", "Run")}</Fixed></button>}
      {sh("step") && onStep && <button data-testid="header-step" style={btn} onClick={onStep} title={tr("1 ステップだけ進める", "Advance one step")}>{L("⏭ 1 ステップ", "Step")}</button>}
      <div data-nb-spacer="1" aria-hidden="true" style={{ flex: 1 }} />
      {extra}
      {sh("demo") && <DemoButton btn={btn} />}
      {sh("lang") && <button style={{ ...btn, boxSizing: "border-box", height: "var(--nb-ctl-h)", display: "inline-flex", alignItems: "center", padding: "0 var(--nb-space-2)" }} data-testid="lang-toggle" aria-label="Language / 言語" title="Language / 言語" onClick={() => setLang(getLang() === "ja" ? "en" : "ja")}>{getLang() === "ja" ? "EN" : "JA"}</button>}
      <Preferences buttonHidden={!sh("prefs")} theme={theme} onTheme={onTheme} />
      {sh("theme") && onTheme && <button data-testid="theme-toggle" style={btn} onClick={onTheme} title="ライト／ダーク / Light-Dark">{theme === "dark" ? tr("☀ ライト", "☀ Light") : tr("☾ ダーク", "☾ Dark")}</button>}
      {sh("open") && onOpen && <button data-testid="header-open" style={btn} onClick={onOpen} title="ファイルを開く / Open a file">{L("開く", "Open")}</button>}
      {sh("save") && onSave && <button data-testid="header-save" style={btn} onClick={onSave} title="ファイルに保存 / Save to a file">{L("保存", "Save")}</button>}
      {sh("group") && <button data-testid="group" title="選択をグループにまとめる / Group selection (Ctrl+G)" disabled={!canGroup} onClick={onGroup} style={{ ...btn, cursor: canGroup ? "pointer" : "default", opacity: canGroup ? 1 : 0.4 }}>{L("⧉ グループ", "Group")}</button>}
      {sh("ungroup") && <button title="グループを解除して、中のノードを取り出す / Ungroup: take the inner nodes out (Ctrl+Shift+G)" data-testid="ungroup" disabled={!canUngroup} onClick={onUngroup} style={{ ...btn, cursor: canUngroup ? "pointer" : "default", opacity: canUngroup ? 1 : 0.4 }}>{L("⧈ 解除", "Ungroup")}</button>}
      <span style={{ order: -1, display: "inline-flex" }}><StatusButton variant={options?.stop?.variant ?? "danger"} title={options?.stop?.title ? tr(options.stop.title.ja, options.stop.title.en) : "すべて止める（シミュレーションと機器） / Stop everything"} onClick={() => { host.send({ type: "stopAll" }); runStopHooks(); onStopAll?.(); }}>{options?.stop?.ja || options?.stop?.en ? L(options.stop.ja ?? options.stop.en ?? "", options.stop.en ?? options.stop.ja ?? "") : L("■ 全停止", "Stop all")}</StatusButton></span>
    </div>
  );
}
