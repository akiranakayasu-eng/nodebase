import { Fixed } from "./Controls";
import { tr, getLang, setLang, useLang } from "./i18n";
import type { createHost } from "../../core/src";
import { layoutPx } from "./theme";
type Host = ReturnType<typeof createHost>;
const modes: { id: "sim" | "device" | "both"; label: string; tip: string }[] = [{ id: "sim", label: "シミュレーション / Simulation", tip: "シミュレーション: 画面の中だけで動かす / Run on screen only" }, { id: "device", label: "実機 / Device", tip: "実機: つないだ機器だけを動かす / Drive the connected device only" }, { id: "both", label: "両方 / Both", tip: "両方: 画面と機器を同時に動かす / Screen and device together" }];

/** Japanese label with an English part that is hidden when the window is narrow (the tooltip keeps both). */
/** Short commit of this build, put in at build time by the bundler (vite `define`); "dev" when not defined. */
declare const __BUILD_REV__: string | undefined;
const BUILD_REV = typeof __BUILD_REV__ === "string" ? __BUILD_REV__ : "dev";
const L = (ja: string, en: string) => <>{tr(ja, en)}</>;

/** Top bar: simulation/device/both switch and an always-visible Stop All. */
export function TopBar({ onUndo, onRedo, extra, host, mode, onSave, onOpen, running, onToggle, onStep, theme, onTheme, onGroup, canGroup, onUngroup, canUngroup, onStopAll }: { onUndo?(): void; onRedo?(): void; extra?: React.ReactNode; onStopAll?(): void; onGroup?(): void; canGroup?: boolean; onUngroup?(): void; canUngroup?: boolean; theme?: string; onTheme?(): void; host: Host; mode: "sim" | "device" | "both"; onSave?(): void; onOpen?(): void; running?: boolean; onToggle?(): void; onStep?(): void }) {
  useLang();
  const btn = { padding: "var(--nb-space-2) var(--nb-space-3)", color: "var(--nb-fg)", background: "transparent", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: 6, cursor: "pointer", whiteSpace: "nowrap" } as const;
  return (
    <div className="nb-topbar" style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", padding: 8, background: "var(--nb-panel)", borderBottom: "var(--nb-border-w) solid var(--nb-line)" }}>
      <style>{`@media (max-width:${layoutPx.narrow}px){.nb-topbar .nb-en{display:none}}`}</style>
      <span data-testid="brand" style={{ display: "inline-flex", alignItems: "center", gap: "var(--nb-space-2)", whiteSpace: "nowrap" }}><b>nodebase</b><span data-testid="build-rev" title={tr(`このビルドのコミット ${BUILD_REV}（末尾の + = 未コミットの変更あり）`, `Commit of this build: ${BUILD_REV} (a trailing + means uncommitted changes)`)} style={{ background: BUILD_REV.endsWith("+") || BUILD_REV === "dev" ? "var(--nb-warn)" : "var(--nb-accent)", color: BUILD_REV.endsWith("+") || BUILD_REV === "dev" ? "var(--nb-on-warn)" : "var(--nb-on-accent)", padding: "0 var(--nb-space-2)", borderRadius: "var(--nb-radius-sm)", fontSize: "var(--nb-font-1)", fontVariantNumeric: "tabular-nums" }}>{BUILD_REV}</span></span>
      {modes.map((m) => <button key={m.id} title={m.tip} aria-pressed={mode === m.id} onClick={() => host.send({ type: "setMode", mode: m.id })}
        style={{ whiteSpace: "nowrap", padding: "var(--nb-space-2) var(--nb-space-3)", color: mode === m.id ? "var(--nb-on-accent)" : "var(--nb-fg)", background: mode === m.id ? "var(--nb-accent)" : "transparent", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: 6, cursor: "pointer" }}>{m.label}</button>)}
      {onUndo && <button aria-label="元に戻す / Undo" title="元に戻す / Undo (Ctrl+Z)" onClick={onUndo} style={btn}>↶</button>}
      {onRedo && <button aria-label="やり直す / Redo" title="やり直す / Redo (Ctrl+Shift+Z)" onClick={onRedo} style={btn}>↷</button>}
      {onToggle && <button style={btn} onClick={onToggle} title={tr("実行 / 一時停止", "Run / Pause")}><Fixed all={[L("⏸ 一時停止", "Pause"), L("▶ 実行", "Run")]}>{running ? L("⏸ 一時停止", "Pause") : L("▶ 実行", "Run")}</Fixed></button>}
      {onStep && <button style={btn} onClick={onStep} title={tr("1 ステップだけ進める", "Advance one step")}>{L("⏭ 1 ステップ", "Step")}</button>}
      <div style={{ flex: 1 }} />
      {extra}
      <button style={{ ...btn, padding: "var(--nb-space-2) var(--nb-space-2)" }} data-testid="lang-toggle" aria-label="Language / 言語" title="Language / 言語" onClick={() => setLang(getLang() === "ja" ? "en" : "ja")}>{getLang() === "ja" ? "EN" : "JA"}</button>
      {onTheme && <button style={btn} onClick={onTheme} title="ライト／ダーク / Light-Dark">{theme === "dark" ? tr("☀ ライト", "☀ Light") : tr("☾ ダーク", "☾ Dark")}</button>}
      {onOpen && <button style={btn} onClick={onOpen} title="ファイルを開く / Open a file">{L("開く", "Open")}</button>}
      {onSave && <button style={btn} onClick={onSave} title="ファイルに保存 / Save to a file">{L("保存", "Save")}</button>}
      <button data-testid="group" title="選択をグループにまとめる / Group selection (Ctrl+G)" disabled={!canGroup} onClick={onGroup} style={{ ...btn, cursor: canGroup ? "pointer" : "default", opacity: canGroup ? 1 : 0.4 }}>{L("⧉ グループ", "Group")}</button>
      <button title="グループを解除して、中のノードを取り出す / Ungroup: take the inner nodes out (Ctrl+Shift+G)" data-testid="ungroup" disabled={!canUngroup} onClick={onUngroup} style={{ ...btn, cursor: canUngroup ? "pointer" : "default", opacity: canUngroup ? 1 : 0.4 }}>{L("⧈ 解除", "Ungroup")}</button>
      <button title="すべて止める（シミュレーションと機器） / Stop everything" onClick={() => { host.send({ type: "stopAll" }); onStopAll?.(); }} style={{ whiteSpace: "nowrap", padding: "var(--nb-space-2) var(--nb-space-4)", fontWeight: 700, color: "var(--nb-on-warn)", background: "var(--nb-warn)", border: "none", borderRadius: 6, cursor: "pointer" }}>{L("■ 全停止", "Stop all")}</button>
    </div>
  );
}
