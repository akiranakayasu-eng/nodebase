// Canvas view preferences (minimap, background grid, grid size, snap). Kept in localStorage; any part of the UI can read, change and watch them.
// キャンバスの表示設定（ミニマップ、背景グリッド、グリッド間隔、スナップ）。localStorage に残す。
import { useSyncExternalStore } from "react";

export type CtlSize = "s" | "m" | "l";
export const CTL_PX: Record<CtlSize, number> = { s: 20, m: 24, l: 30 };
export interface ViewPrefs { /** Show only the nodes within this many hops of the selection (0 = off, show all). Follows the selection; nothing selected = show all. */ focus: number; minimap: boolean; grid: boolean; gridSize: number; snap: boolean; ctl: CtlSize; /** UI size in percent (80–140; 100 = as designed). */ scale: number; /** Shrink the UI a little when the window is narrow (down to 85 %), like a Blender resolution scale that follows the window. */ autoFit: boolean; /** Short animations such as the afterimage when a panel folds (the OS "reduce motion" setting always wins). */ motion: boolean }
export const SCALE_MIN = 80, SCALE_MAX = 140;
export const GRID_SIZES = [10, 20, 40, 80] as const;
const KEY = "nodebase-view-prefs", OLD_MINIMAP = "nodebase-minimap";
const defaults: ViewPrefs = { focus: 0, minimap: true, grid: true, gridSize: 20, snap: true, ctl: "m", scale: 100, autoFit: false, motion: true };
function load(): ViewPrefs {
  let p = { ...defaults };
  try { const raw = localStorage.getItem(KEY); const saved = raw ? JSON.parse(raw) : {}; p = { ...p, ...saved }; const m = localStorage.getItem(OLD_MINIMAP); if (!("minimap" in saved) && m) p.minimap = m !== "off"; } catch { /* private mode */ }
  if (!GRID_SIZES.includes(p.gridSize as never)) p.gridSize = defaults.gridSize;
  if (!(p.ctl in CTL_PX)) p.ctl = "m";
  if (![0, 1, 2, 3].includes(p.focus)) p.focus = 0;
  if (!(p.scale >= SCALE_MIN && p.scale <= SCALE_MAX)) p.scale = 100;
  return p;
}
/** Control size (Preferences): every button, toggle and choice has the same height (24 px = the panel buttons); S / L scale all of them together and ui-core's density. */
function applyCtl(c: CtlSize): void { if (typeof document === "undefined") return; const r = document.documentElement; r.style.setProperty("--nb-ctl-h-pref", `${CTL_PX[c]}px`); if (c === "m") r.removeAttribute("data-uw-density"); else r.setAttribute("data-uw-density", c === "s" ? "compact" : "roomy"); }
// UI size: every ui-core / nodebase size token (control height, tab row, spacing, text, icons) is multiplied by one factor, so the whole UI shrinks or grows together.
const BASE: Record<string, number> = { "--uw-hit": 24, "--uw-header-h": 24, "--uw-tab-btn": 24, "--uw-space-1": 4, "--uw-space-2": 8, "--uw-space-3": 12, "--uw-space-4": 16, "--uw-space-5": 24, "--uw-font": 12.5, "--uw-font-small": 10.5, "--uw-font-section": 11, "--uw-icon": 15, "--uw-font-4": 15, "--uw-font-5": 18 };
export const effectiveScale = (p: ViewPrefs): number => { const w = typeof window === "undefined" ? 1280 : window.innerWidth; return (p.scale / 100) * (p.autoFit ? Math.max(0.85, Math.min(1, w / 1280)) : 1); };
function applyScale(p: ViewPrefs): void { if (typeof document === "undefined") return; const r = document.documentElement; const k = effectiveScale(p); const f = (v: number) => `${Math.round(v * k * 100) / 100}px`;
  if (Math.abs(k - 1) < 0.001) { for (const n of Object.keys(BASE)) r.style.removeProperty(n); applyCtl(p.ctl); return; }
  for (const [n, v] of Object.entries(BASE)) r.style.setProperty(n, f(v)); r.style.setProperty("--nb-ctl-h-pref", f(CTL_PX[p.ctl])); }
function applyMotion(on: boolean): void { if (typeof document === "undefined") return; if (on) document.documentElement.removeAttribute("data-uw-motion"); else document.documentElement.setAttribute("data-uw-motion", "off"); }
let cur: ViewPrefs = load(); const subs = new Set<() => void>(); applyCtl(cur.ctl); applyScale(cur); applyMotion(cur.motion);
if (typeof window !== "undefined") window.addEventListener("resize", () => { if (cur.autoFit) applyScale(cur); });
export const getViewPrefs = (): ViewPrefs => cur;
export function setViewPrefs(patch: Partial<ViewPrefs>): void {
  cur = { ...cur, ...patch }; applyCtl(cur.ctl); applyScale(cur); applyMotion(cur.motion);
  try { localStorage.setItem(KEY, JSON.stringify(cur)); localStorage.setItem(OLD_MINIMAP, cur.minimap ? "on" : "off"); } catch { /* private mode */ }
  subs.forEach((f) => f());
}
export const useViewPrefs = (): ViewPrefs => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, getViewPrefs);
/** Grid spacing drawn at this zoom: doubled until it is at least 8 px on screen, so the dots stay readable when zoomed out. */
export function visibleGap(size: number, zoom: number): number { let g = size; while (g * zoom < 8 && g < 4096) g *= 2; return g; }
