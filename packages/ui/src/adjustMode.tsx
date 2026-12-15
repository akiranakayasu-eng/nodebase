// UI adjust mode (Ctrl/Cmd+Shift+E, or "Adjust UI" in a panel's ⋯ menu): while it is on, the buttons of a panel's bar can be dragged into another order and hidden (right-click);
// hidden ones come back from Panel settings. Clicks do nothing in this mode. Entering the mode moves nothing (outlines only); only your drags move buttons.
// UI 調整モード: オンの間、パネルのバーのボタンをドラッグで並べ替え、右クリックで非表示にできる。非表示は「パネルの設定」から戻せる。
import { useEffect, useSyncExternalStore } from "react";
import { tr, useLang } from "./i18n";
import { ActionButton } from "./Controls";
import { panelBar, panelOrder, setPanelOrder, setPanelPref, resetPanelPrefs } from "./panelPrefs";

let on = false; const subs = new Set<() => void>();
export const isAdjusting = () => on;
export function setAdjusting(v: boolean): void { on = v; document.documentElement.toggleAttribute("data-nb-adjust", v); subs.forEach((f) => f()); }
export const useAdjusting = (): boolean => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, isAdjusting);
export const ADJUST_STYLE = `[data-nb-adjust] [data-nb-bar]>*{outline:var(--nb-border-w) dashed var(--nb-accent);outline-offset:calc(-1 * var(--nb-border-w));cursor:grab!important;user-select:none}[data-nb-adjust] [data-nb-bar]>*[data-nb-drag]{opacity:.5}[data-nb-adjust] [data-nb-bar]>*[data-nb-over]{outline:calc(var(--nb-border-w) * 2) solid var(--nb-accent)}`;

const itemOf = (el: Element | null): { bar: HTMLElement; item: HTMLElement; panel: string } | null => { const bar = el?.closest("[data-nb-bar]") as HTMLElement | null; if (!bar) return null; let item: Element | null = el; while (item && item.parentElement !== bar) item = item.parentElement; return item ? { bar, item: item as HTMLElement, panel: bar.dataset.nbBar! } : null; };
const keyOfItem = (panel: string, item: HTMLElement): string | null => { for (const [k, ids] of Object.entries(panelBar(panel))) for (const id of ids) if (item.matches(`[data-testid="${id}"]`) || item.querySelector(`[data-testid="${id}"]`)) return k; return null; };

/** Mount once (in App): the keyboard shortcut, the drag / right-click handling and the small notice. */
export function AdjustMode() {
  useLang(); const adj = useAdjusting();
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "e") { e.preventDefault(); setAdjusting(!isAdjusting()); } else if (e.key === "Escape" && isAdjusting()) setAdjusting(false); };
    const event = () => setAdjusting(!isAdjusting());
    window.addEventListener("keydown", key); window.addEventListener("nodebase:adjust-ui", event);
    // block clicks on the bar buttons while adjusting
    const block = (e: Event) => { if (isAdjusting() && itemOf(e.target as Element)) { e.stopPropagation(); e.preventDefault(); } };
    let drag: { panel: string; key: string; item: HTMLElement; over?: HTMLElement; after?: boolean } | null = null;
    const down = (e: PointerEvent) => { if (!isAdjusting() || e.button !== 0) return; const it = itemOf(e.target as Element); if (!it) return; const key = keyOfItem(it.panel, it.item); if (!key) return; e.stopPropagation(); e.preventDefault(); drag = { panel: it.panel, key, item: it.item }; it.item.setAttribute("data-nb-drag", "1"); };
    const move = (e: PointerEvent) => { if (!drag) return; const t = itemOf(document.elementFromPoint(e.clientX, e.clientY)); drag.item.parentElement?.querySelectorAll("[data-nb-over]").forEach((x) => x.removeAttribute("data-nb-over")); if (t && t.panel === drag.panel && t.item !== drag.item) { const r = t.item.getBoundingClientRect(); drag.over = t.item; drag.after = e.clientX > r.left + r.width / 2; t.item.setAttribute("data-nb-over", "1"); } else drag.over = undefined; };
    const up = () => { if (!drag) return; const d = drag; drag = null; d.item.removeAttribute("data-nb-drag"); d.item.parentElement?.querySelectorAll("[data-nb-over]").forEach((x) => x.removeAttribute("data-nb-over"));
      if (!d.over) return; const to = keyOfItem(d.panel, d.over); if (!to || to === d.key) return; const keys = panelOrder(d.panel).filter((k) => k !== d.key); const i = keys.indexOf(to); keys.splice(d.after ? i + 1 : i, 0, d.key); setPanelOrder(d.panel, keys); };
    const ctx = (e: MouseEvent) => { if (!isAdjusting()) return; const it = itemOf(e.target as Element); if (!it) return; const key = keyOfItem(it.panel, it.item); if (!key) return; e.preventDefault(); e.stopPropagation(); setPanelPref(it.panel, key, false); };
    for (const t of ["click", "dblclick", "mouseup"]) window.addEventListener(t, block, true);
    window.addEventListener("pointerdown", down, true); window.addEventListener("pointermove", move, true); window.addEventListener("pointerup", up, true); window.addEventListener("contextmenu", ctx, true);
    return () => { window.removeEventListener("keydown", key); window.removeEventListener("nodebase:adjust-ui", event); for (const t of ["click", "dblclick", "mouseup"]) window.removeEventListener(t, block, true); window.removeEventListener("pointerdown", down, true); window.removeEventListener("pointermove", move, true); window.removeEventListener("pointerup", up, true); window.removeEventListener("contextmenu", ctx, true); };
  }, []);
  if (!adj) return null;
  const panels = [...document.querySelectorAll("[data-nb-bar]")].map((e) => (e as HTMLElement).dataset.nbBar!);
  return <div data-testid="adjust-bar" role="status" style={{ position: "fixed", zIndex: 90, top: 8, left: "50%", transform: "translateX(-50%)", display: "flex", alignItems: "center", gap: "var(--nb-space-3)", padding: "0 var(--nb-space-3)", minHeight: "var(--nb-ctl-h)", background: "var(--nb-accent)", color: "var(--nb-on-accent)", borderRadius: "var(--nb-radius)", boxShadow: "var(--nb-shadow)", whiteSpace: "nowrap" }}>
    <b>{tr("UI 調整モード", "Adjust UI")}</b><span>{tr("ドラッグで並べ替え・右クリックで非表示（戻すのは ⋯ → パネルの設定）", "Drag to reorder · right-click to hide (bring back in ⋯ → Panel settings)")}</span>
    <ActionButton testId="adjust-reset" onClick={() => panels.forEach((p) => resetPanelPrefs(p))}>{tr("既定に戻す", "Reset")}</ActionButton>
    <ActionButton testId="adjust-done" onClick={() => setAdjusting(false)}>{tr("終了", "Done")}</ActionButton>
  </div>;
}
