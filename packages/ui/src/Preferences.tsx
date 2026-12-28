import { useEffect, useRef, useState } from "react";
import { ChoiceButton, ToggleButton } from "./Controls";
import { tr, useLang, getLang, setLang } from "./i18n";
import { PluginsPane } from "./PluginsPane";
import { setViewPrefs, useViewPrefs, SCALE_MIN, SCALE_MAX, type CtlSize } from "./viewPrefs";

/**
 * Preferences (Akira 2026-12-15): one small pop-up, overlaid (it never pushes the UI), opened from the top bar, Ctrl/Cmd+, or the OS menu.
 * Rows are declared in a list so more settings can be added without touching the layout. Today: control size.
 */
export function Preferences({ buttonHidden = false, theme, onTheme }: { buttonHidden?: boolean; theme?: string; onTheme?: () => void } = {}) {
  useLang();
  const [open, setOpenRaw] = useState(false); const [at, setAt] = useState({ top: 0, right: 0 }); const place = () => { const r = box.current?.getBoundingClientRect(); if (r) setAt({ top: r.bottom + 4, right: Math.max(0, window.innerWidth - r.right) }); }; const setOpen = (v: boolean | ((x: boolean) => boolean)) => setOpenRaw((x) => { const n = typeof v === "function" ? v(x) : v; if (n) place(); return n; }); const box = useRef<HTMLSpanElement>(null); const prefs = useViewPrefs();
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key === ",") { e.preventDefault(); setOpen((v) => !v); } if (e.key === "Escape") setOpen(false); };
    const o = () => setOpen(true); const down = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener("keydown", k); window.addEventListener("nodebase:preferences", o); window.addEventListener("pointerdown", down, true);
    return () => { window.removeEventListener("keydown", k); window.removeEventListener("nodebase:preferences", o); window.removeEventListener("pointerdown", down, true); };
  }, []);
  const [cat, setCat] = useState<string>(() => { try { return localStorage.getItem("nodebase-prefs-cat") ?? "interface"; } catch { return "interface"; } });
  const pickCat = (c: string) => { setCat(c); try { localStorage.setItem("nodebase-prefs-cat", c); } catch { /* private mode */ } };
  const CATS: { id: string; ja: string; en: string }[] = [{ id: "interface", ja: "インターフェース", en: "Interface" }, { id: "language", ja: "言語とテーマ", en: "Language & theme" }, { id: "plugins", ja: "プラグイン", en: "Plugins" }];
  const catOf: Record<string, string> = { ctl: "interface", scale: "interface", lang: "language", theme: "language" };
  const rows: { id: string; label: string; control: React.ReactNode }[] = [
    { id: "ctl", label: tr("ボタンの高さ", "Button height"), control: <ChoiceButton testId="pref-ctl" value={prefs.ctl} options={[{ value: "s" as CtlSize, label: tr("小", "Small") }, { value: "m" as CtlSize, label: tr("標準", "Standard") }, { value: "l" as CtlSize, label: tr("大", "Large") }]} onChange={(v) => setViewPrefs({ ctl: v })} title={tr("すべてのボタン・切り替え・選択式の高さ（標準＝パネルのボタンと同じ）", "Height of every button, toggle and choice (Standard = the panel buttons)")} /> },
    { id: "motion", label: tr("動き", "Motion"), control: <ToggleButton testId="pref-motion" on={prefs.motion} onToggle={() => setViewPrefs({ motion: !prefs.motion })} title={tr("パネルを畳むときの残像などの短い動き（OS の「視差効果を減らす」がオンなら常に切れる）", "Short animations such as the afterimage when a panel folds (always off when the OS reduce-motion setting is on)")}>{tr("動きを使う", "Use motion")}</ToggleButton> },
    { id: "lang", label: tr("言語", "Language"), control: <ChoiceButton testId="pref-lang" value={getLang() === "ja" ? "ja" : "en"} options={[{ value: "en", label: "English" }, { value: "ja", label: "日本語" }]} onChange={(v) => { if (v !== getLang()) setLang(v as "ja" | "en"); }} title={tr("表示の言語（既定は English）", "Display language (default English)")} /> },
    ...(onTheme ? [{ id: "theme", label: tr("テーマ", "Theme"), control: <ChoiceButton testId="pref-theme" value={theme === "light" ? "light" : "dark"} options={[{ value: "dark", label: tr("ダーク", "Dark") }, { value: "light", label: tr("ライト", "Light") }]} onChange={(v) => { if (v !== (theme === "light" ? "light" : "dark")) onTheme(); }} title={tr("見た目の明暗", "Light or dark look")} /> }] : []),
    { id: "scale", label: tr("UI の大きさ", "UI size"), control: <span style={{ display: "inline-flex", alignItems: "center", gap: "var(--nb-space-2)" }}>
      <input type="range" data-testid="pref-scale" min={SCALE_MIN} max={SCALE_MAX} step={5} value={prefs.scale} aria-label={tr("UI の大きさ（%）", "UI size (%)")} onChange={(e) => setViewPrefs({ scale: Number(e.target.value) })} title={tr("ボタン・余白・文字・アイコンをまとめて拡大縮小（80〜140 %）。ダブルクリックで 100 %", "Scale buttons, spacing, text and icons together (80–140 %). Double-click for 100 %")} onDoubleClick={() => setViewPrefs({ scale: 100 })} style={{ width: "10rem", flex: "0 0 auto" }} />
      <span data-testid="pref-scale-value" style={{ display: "inline-block", width: "4ch", textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{prefs.scale}%</span>
      <ToggleButton testId="pref-autofit" on={prefs.autoFit} onToggle={() => setViewPrefs({ autoFit: !prefs.autoFit })} title={tr("ウィンドウが狭いときは自動で少し小さくする（最小 85 %）", "Shrink a little automatically when the window is narrow (down to 85 %)")}>{tr("窓に合わせる", "Fit window")}</ToggleButton></span> },
  ];
  return <span ref={box} style={{ position: "relative", display: "inline-flex" }}>
    <button data-testid="prefs-open" aria-haspopup="dialog" aria-expanded={open} title={tr("設定 (Ctrl/Cmd+,)", "Preferences (Ctrl/Cmd+,)")} onClick={() => setOpen(!open)}
      style={{ boxSizing: "border-box", height: "var(--nb-ctl-h)", display: buttonHidden ? "none" : "inline-flex", alignItems: "center", padding: "0 var(--nb-space-2)", color: "var(--nb-fg)", background: "transparent", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: 6, cursor: "pointer", whiteSpace: "nowrap" }}>⚙<span className="nb-en">&nbsp;Preferences</span></button>
    {open && <div role="dialog" data-testid="prefs" aria-label="Preferences" style={{ position: "fixed", top: at.top, left: "50%", marginLeft: "calc(min(46em, calc(100vw - var(--nb-space-4))) / -2)", zIndex: 80, padding: "var(--nb-space-3)", width: "min(46em, calc(100vw - var(--nb-space-4)))", height: "min(28em, calc(100vh - 4 * var(--nb-space-4)))", boxSizing: "border-box", overflow: "hidden", display: "flex", flexDirection: "column", gap: "var(--nb-space-2)", background: "var(--nb-panel)", color: "var(--nb-fg)", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: "var(--nb-radius-sm)", boxShadow: "var(--nb-shadow)" }}>
      <b>Preferences</b>
      <div style={{ display: "flex", gap: "var(--nb-space-3)", flex: "1 1 auto", minHeight: 0 }}>
        <div role="tablist" aria-orientation="vertical" data-testid="prefs-cats" style={{ flex: "0 0 11em", display: "flex", flexDirection: "column", gap: "var(--nb-space-1)", borderRight: "var(--nb-border-w) solid var(--nb-line)", paddingRight: "var(--nb-space-2)" }}>
          {CATS.map((c) => <button key={c.id} role="tab" aria-selected={cat === c.id} data-testid={`prefs-cat-${c.id}`} onClick={() => pickCat(c.id)}
            style={{ boxSizing: "border-box", height: "var(--nb-ctl-h)", textAlign: "left", padding: "0 var(--nb-space-2)", font: "inherit", cursor: "pointer", color: "var(--nb-fg)", fontWeight: cat === c.id ? 600 : 400, background: cat === c.id ? "color-mix(in srgb, var(--nb-accent) 16%, var(--nb-panel))" : "transparent", boxShadow: cat === c.id ? "inset 0.125rem 0 0 var(--nb-accent)" : "none", border: 0, borderRadius: "var(--nb-radius-sm)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{tr(c.ja, c.en)}</button>)}
        </div>
        <div role="tabpanel" data-testid="prefs-pane" style={{ flex: "1 1 0", minWidth: 0, overflowY: "auto", display: "flex", flexDirection: "column", gap: "var(--nb-space-2)" }}>
          {rows.filter((r) => (catOf[r.id] ?? "interface") === cat).map((r) => <div key={r.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "var(--nb-space-3)", flexWrap: "wrap" }}><span>{r.label}</span>{r.control}</div>)}
          {cat === "plugins" && <PluginsPane />}
        </div>
      </div>
    </div>}
  </span>;
}
