// Canvas view preferences (minimap, background grid, grid size, snap). Kept in localStorage; any part of the UI can read, change and watch them.
// キャンバスの表示設定（ミニマップ、背景グリッド、グリッド間隔、スナップ）。localStorage に残す。
import { useSyncExternalStore } from "react";

export type CtlSize = "s" | "m" | "l";
export const CTL_PX: Record<CtlSize, number> = { s: 20, m: 24, l: 30 };
export interface ViewPrefs { minimap: boolean; grid: boolean; gridSize: number; snap: boolean; ctl: CtlSize }
export const GRID_SIZES = [10, 20, 40, 80] as const;
const KEY = "nodebase-view-prefs", OLD_MINIMAP = "nodebase-minimap";
const defaults: ViewPrefs = { minimap: true, grid: true, gridSize: 20, snap: true, ctl: "m" };
function load(): ViewPrefs {
  let p = { ...defaults };
  try { const raw = localStorage.getItem(KEY); const saved = raw ? JSON.parse(raw) : {}; p = { ...p, ...saved }; const m = localStorage.getItem(OLD_MINIMAP); if (!("minimap" in saved) && m) p.minimap = m !== "off"; } catch { /* private mode */ }
  if (!GRID_SIZES.includes(p.gridSize as never)) p.gridSize = defaults.gridSize;
  if (!(p.ctl in CTL_PX)) p.ctl = "m";
  return p;
}
/** Control size (Preferences): every button, toggle and choice has the same height (24 px = the panel buttons); S / L scale all of them together and ui-core's density. */
function applyCtl(c: CtlSize): void { if (typeof document === "undefined") return; const r = document.documentElement; r.style.setProperty("--nb-ctl-h-pref", `${CTL_PX[c]}px`); if (c === "m") r.removeAttribute("data-uw-density"); else r.setAttribute("data-uw-density", c === "s" ? "compact" : "roomy"); }
let cur: ViewPrefs = load(); const subs = new Set<() => void>(); applyCtl(cur.ctl);
export const getViewPrefs = (): ViewPrefs => cur;
export function setViewPrefs(patch: Partial<ViewPrefs>): void {
  cur = { ...cur, ...patch }; applyCtl(cur.ctl);
  try { localStorage.setItem(KEY, JSON.stringify(cur)); localStorage.setItem(OLD_MINIMAP, cur.minimap ? "on" : "off"); } catch { /* private mode */ }
  subs.forEach((f) => f());
}
export const useViewPrefs = (): ViewPrefs => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, getViewPrefs);
/** Grid spacing drawn at this zoom: doubled until it is at least 8 px on screen, so the dots stay readable when zoomed out. */
export function visibleGap(size: number, zoom: number): number { let g = size; while (g * zoom < 8 && g < 4096) g *= 2; return g; }
