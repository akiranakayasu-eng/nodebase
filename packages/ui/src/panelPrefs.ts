// Per-panel settings (panel ⋯ menu → "Panel settings…"). A panel declares what a person may switch; the value is kept per user (this device, localStorage), not in the project file.
// パネルごとの設定。パネルが「切り替えられる項目」を宣言し、値は使う人ごと（この端末）に保存する。プロジェクトのファイルには入れない。
import { useSyncExternalStore } from "react";

export interface PanelSettingDef { key: string; ja: string; en: string; /** default when never changed */ default: boolean }
const defs = new Map<string, PanelSettingDef[]>();
/** A panel (by its kind id) declares its settings. Plugins and apps may declare for their own panels. */
export function declarePanelSettings(panelId: string, list: PanelSettingDef[]): void { defs.set(panelId, list); }
export const panelSettingDefs = (panelId: string): PanelSettingDef[] => defs.get(panelId) ?? [];
export const panelTitleOf: Record<string, [string, string]> = { library: ["Library", "Library"], inspector: ["Inspector", "Inspector"], scope: ["Timeline", "Timeline"] };

const KEY = "nodebase-panel-prefs";
let cur: Record<string, Record<string, boolean>> = (() => { try { return JSON.parse(localStorage.getItem(KEY) ?? "{}"); } catch { return {}; } })();
const subs = new Set<() => void>();
const emit = () => { subs.forEach((f) => f()); };
export function getPanelPref(panelId: string, key: string): boolean {
  const v = cur[panelId]?.[key]; if (typeof v === "boolean") return v;
  return panelSettingDefs(panelId).find((d) => d.key === key)?.default ?? true;
}
export function setPanelPref(panelId: string, key: string, value: boolean): void {
  cur = { ...cur, [panelId]: { ...(cur[panelId] ?? {}), [key]: value } };
  try { localStorage.setItem(KEY, JSON.stringify(cur)); } catch { /* private mode */ }
  emit();
}
/** Back to the defaults (the Reset of the settings pop-up). */
export function resetPanelPrefs(panelId: string): void { const { [panelId]: _drop, ...rest } = cur; cur = rest; try { localStorage.setItem(KEY, JSON.stringify(cur)); } catch { /* private mode */ } emit(); }
const snap = () => cur;
/** Read one setting and re-render when it changes. */
export function usePanelPref(panelId: string, key: string): boolean {
  useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, snap);
  return getPanelPref(panelId, key);
}

// The base panels' own settings (nothing app-specific).
declarePanelSettings("library", [{ key: "recent", ja: "最近使った", en: "Recent", default: true }, { key: "favorites", ja: "お気に入り", en: "Favourites", default: true }]);
declarePanelSettings("scope", [{ key: "record", ja: "Record ボタン", en: "Record button", default: true }, { key: "trigger", ja: "Trigger ボタン", en: "Trigger button", default: true }, { key: "export", ja: "CSV・PNG ボタン", en: "CSV / PNG buttons", default: true }]);
declarePanelSettings("inspector", [{ key: "search", ja: "検索欄", en: "Search field", default: true }]);
