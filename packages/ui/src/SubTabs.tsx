import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { tr, useLang } from "./i18n";

/**
 * SubTabs: a row of tabs inside a panel (Controls / Stage / Layout …), one size smaller than the panel tabs of the layout
 * and drawn the same way: text only, the selected one bold with an accent bar under it.
 *  - never wraps and never changes height: tabs that do not fit move, in order, into a "…" menu (drawn over the UI, never pushing it);
 *    the selected tab shows its bar on "…" while it is in the menu
 *  - the width of a tab does not change when it is selected (the bold text's width is reserved)
 *  - keyboard: ← → Home End move and select, Enter / Space too; Tab goes in and out as one stop
 *  - `storageKey`: the selection is kept in localStorage under that key
 *  - labels are `{ja, en}` (or a plain `label`) and follow the app language
 * Generic: the component knows nothing about any app.
 */
export interface SubTab { id: string; ja?: string; en?: string; label?: string; disabled?: boolean;
  /** A small state dot before the label (same size in every state, so nothing moves): "off" hollow, "on" a quiet filled dot (the source is live), "active" an accent dot (it is reacting now). Omit for no dot. */
  dot?: "off" | "on" | "active";
  /** A short explanation shown as the tab's tooltip. */
  hint?: { ja: string; en: string } }
export interface SubTabsProps { tabs: SubTab[]; value?: string; defaultValue?: string; onChange?(id: string): void; storageKey?: string; testId?: string; ariaLabel?: string;
  /** "tabs" (default): text with an accent bar. "segment": one thin frame with dividers, the selected segment filled (a mode switch). "pill": separate rounded chips, the selected one inverted. */
  look?: "tabs" | "segment" | "pill" }

const text = (t: SubTab) => t.label ?? tr(t.ja ?? t.en ?? t.id, t.en ?? t.ja ?? t.id);

/** The current value of a SubTabs that keeps its own state: for a host that needs to read or set it. */
export function readSubTab(storageKey: string): string | null { try { return window.localStorage.getItem(storageKey); } catch { return null; } }

type Look = NonNullable<SubTabsProps["look"]>;
const tabStyle = (sel: boolean, disabled?: boolean, look: Look = "tabs", idx = 0): React.CSSProperties => ({
  position: "relative", flex: "0 0 auto", boxSizing: "border-box", minHeight: "var(--nb-ctl-h)", padding: "0 var(--nb-space-2)", border: 0, borderRadius: 0, background: "transparent",
  font: "inherit", fontSize: "var(--nb-font-section)", fontWeight: sel ? 600 : 400, color: sel ? "var(--nb-fg)" : "var(--nb-muted)", cursor: disabled ? "default" : "pointer", opacity: disabled ? 0.5 : 1,
  whiteSpace: "nowrap", display: "inline-flex", alignItems: "center",
  ...(look === "segment" ? { boxShadow: idx > 0 ? "inset var(--nb-border-w) 0 0 var(--nb-line)" : "none", background: sel ? "color-mix(in srgb, var(--nb-seg-accent, var(--nb-fg)) var(--nb-seg-mix, 16%), var(--nb-panel))" : "transparent" } : {}),
  ...(look === "pill" ? { borderRadius: "var(--nb-ctl-h)", background: sel ? "var(--nb-fg)" : "transparent", color: sel ? "var(--nb-panel)" : "var(--nb-muted)" } : {}),
});
const bar = (on: boolean, look: Look = "tabs"): React.CSSProperties => look !== "tabs" ? { display: "none" } : ({ position: "absolute", left: "var(--nb-space-1)", right: "var(--nb-space-1)", bottom: 0, height: "var(--nb-bar-h, 0.125rem)", borderRadius: "var(--nb-radius-sm) var(--nb-radius-sm) 0 0", background: on ? "var(--nb-accent)" : "transparent" });

export function SubTabs({ tabs, value, defaultValue, onChange, storageKey, testId = "subtabs", ariaLabel, look = "tabs" }: SubTabsProps) {
  useLang();
  const first = tabs.find((t) => !t.disabled)?.id ?? tabs[0]?.id ?? "";
  const [own, setOwn] = useState<string>(() => { const s = storageKey ? readSubTab(storageKey) : null; return s && tabs.some((t) => t.id === s) ? s : defaultValue && tabs.some((t) => t.id === defaultValue) ? defaultValue : first; });
  const cur = value !== undefined ? value : own;
  const select = (id: string) => { if (id === cur) return; if (value === undefined) setOwn(id); if (storageKey) { try { window.localStorage.setItem(storageKey, id); } catch { /* ignore */ } } onChange?.(id); };
  const row = useRef<HTMLDivElement>(null), ruler = useRef<HTMLDivElement>(null), moreRef = useRef<HTMLButtonElement>(null);
  const [fit, setFit] = useState(tabs.length), [menu, setMenu] = useState<{ left: number; top: number } | null>(null);
  const labels = tabs.map(text).join("\u0000");
  const measure = useCallback(() => {
    const r = row.current, m = ruler.current; if (!r || !m) return;
    const ws = Array.from(m.querySelectorAll<HTMLElement>("[data-ruler=tab]")).map((e) => e.getBoundingClientRect().width), moreW = m.querySelector<HTMLElement>("[data-ruler=more]")?.getBoundingClientRect().width ?? 0;
    const W = r.clientWidth, gap = parseFloat(getComputedStyle(m).columnGap) || 0; let k = ws.length, sum = ws.reduce((a, b) => a + b, 0) + gap * Math.max(0, ws.length - 1);
    if (sum > W + 0.5) { k = 0; sum = 0; while (k < ws.length && sum + ws[k] + moreW + gap * (k + 1) <= W + 0.5) { sum += ws[k] + gap; k++; } }
    setFit((p) => (p === k ? p : k));
  }, []);
  useLayoutEffect(measure, [measure, labels, tabs.length]);
  useEffect(() => { const r = row.current; if (!r) return; const ro = new ResizeObserver(measure); ro.observe(r); const mo = new MutationObserver(measure); mo.observe(document.documentElement, { attributes: true, attributeFilter: ["style"] }); return () => { ro.disconnect(); mo.disconnect(); }; }, [measure]);
  useEffect(() => { if (!menu) return; const down = (e: PointerEvent) => { if (!moreRef.current?.contains(e.target as Node) && !(e.target as Element).closest?.("[data-subtabs-menu]")) setMenu(null); }; const key = (e: KeyboardEvent) => { if (e.key === "Escape") setMenu(null); }; window.addEventListener("pointerdown", down, true); window.addEventListener("keydown", key, true); return () => { window.removeEventListener("pointerdown", down, true); window.removeEventListener("keydown", key, true); }; }, [menu]);
  const shown = tabs.slice(0, fit), hidden = tabs.slice(fit), inMenu = hidden.some((t) => t.id === cur);
  const move = (dir: number, to?: number) => { const en = tabs.filter((t) => !t.disabled); if (!en.length) return; const i = en.findIndex((t) => t.id === cur); const n = to !== undefined ? en[to < 0 ? en.length - 1 : to] : en[(i + dir + en.length) % en.length]; select(n.id); requestAnimationFrame(() => row.current?.querySelector<HTMLElement>(`[data-tab-id="${CSS.escape(n.id)}"]`)?.focus() ?? moreRef.current?.focus()); };
  const onKey = (e: React.KeyboardEvent) => { if (e.key === "ArrowRight") { e.preventDefault(); move(1); } else if (e.key === "ArrowLeft") { e.preventDefault(); move(-1); } else if (e.key === "Home") { e.preventDefault(); move(0, 0); } else if (e.key === "End") { e.preventDefault(); move(0, -1); } };
  const openMenu = () => { const b = moreRef.current?.getBoundingClientRect(); if (!b) return; setMenu((m) => (m ? null : { left: Math.max(0, Math.min(b.left, window.innerWidth - b.width * 6)), top: b.bottom })); };
  const dotOf = (t: SubTab) => t.dot === undefined ? null : <span aria-hidden="true" data-dot={t.dot} style={{ flex: "0 0 auto", boxSizing: "border-box", width: "0.5rem", height: "0.5rem", marginRight: "var(--nb-space-1)", borderRadius: "50%", border: `var(--nb-border-w) solid ${t.dot === "active" ? "var(--nb-accent)" : "var(--nb-muted)"}`, background: t.dot === "active" ? "var(--nb-accent)" : t.dot === "on" ? "var(--nb-muted)" : "transparent" }} />;
  const sizer = (t: SubTab) => <>{dotOf(t)}<span style={{ display: "inline-grid" }}><span style={{ gridArea: "1 / 1", fontWeight: 600, visibility: "hidden", height: 0, overflow: "hidden" }} aria-hidden="true">{text(t)}</span><span style={{ gridArea: "1 / 1" }}>{text(t)}</span></span></>;
  return <div ref={row} role="tablist" aria-label={ariaLabel} data-testid={testId} data-value={cur} onKeyDown={onKey}
    style={{ position: "relative", display: "flex", flexWrap: "nowrap", alignItems: "stretch", minWidth: 0, width: "100%", overflow: "hidden", ...(look === "tabs" ? { borderBottom: "var(--nb-border-w) solid var(--nb-line)" } : look === "segment" ? { border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: "var(--nb-radius)" } : { gap: "var(--nb-space-1)" }) }}>
    {shown.map((t, ix) => { const sel = t.id === cur; return <button key={t.id} role="tab" type="button" data-testid={`${testId}-${t.id}`} data-tab-id={t.id} title={t.hint ? tr(t.hint.ja, t.hint.en) : undefined} aria-selected={sel} tabIndex={sel ? 0 : -1} disabled={t.disabled} onClick={() => select(t.id)} style={tabStyle(sel, t.disabled, look, ix)}>{sizer(t)}<span aria-hidden="true" data-bar={sel ? "on" : "off"} style={bar(sel, look)} /></button>; })}
    {hidden.length > 0 && <button ref={moreRef} type="button" role="tab" aria-haspopup="menu" aria-expanded={!!menu} aria-selected={inMenu} tabIndex={inMenu ? 0 : -1} data-testid={`${testId}-more`} title={tr("ほかのタブ", "More tabs")} onClick={openMenu} style={tabStyle(inMenu, false, look, shown.length)}>…<span aria-hidden="true" data-bar={inMenu ? "on" : "off"} style={bar(inMenu, look)} /></button>}
    {menu && <div role="menu" data-subtabs-menu data-testid={`${testId}-menu`} style={{ position: "fixed", left: menu.left, top: menu.top, zIndex: 70, padding: "var(--nb-space-1)", background: "var(--nb-panel)", color: "var(--nb-fg)", border: "var(--nb-border-w) solid var(--nb-line)", borderRadius: "var(--nb-radius)", boxShadow: "0 var(--nb-space-1) var(--nb-space-3) var(--nb-line)", display: "flex", flexDirection: "column", minWidth: "8em" }}>
      {hidden.map((t) => <button key={t.id} role="menuitemradio" aria-checked={t.id === cur} disabled={t.disabled} data-testid={`${testId}-menu-${t.id}`} onClick={() => { setMenu(null); select(t.id); }} style={{ ...tabStyle(t.id === cur, t.disabled), justifyContent: "flex-start", fontWeight: t.id === cur ? 600 : 400 }}>{text(t)}</button>)}
    </div>}
    <div ref={ruler} aria-hidden="true" style={{ position: "absolute", visibility: "hidden", pointerEvents: "none", height: 0, width: "max-content", overflow: "hidden", display: "flex", whiteSpace: "nowrap", ...(look === "pill" ? { gap: "var(--nb-space-1)" } : {}) }}>
      {tabs.map((t) => <span key={t.id} data-ruler="tab" style={tabStyle(false, false, look)}>{sizer(t)}</span>)}
      <span data-ruler="more" style={tabStyle(false, false, look)}>…</span>
    </div>
  </div>;
}
