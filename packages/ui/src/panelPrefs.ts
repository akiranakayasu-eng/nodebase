// Per-panel settings (panel ⋯ menu → "Panel settings…"). A panel declares what a person may switch; the value is kept per user (this device, localStorage), not in the project file.
// パネルごとの設定。パネルが「切り替えられる項目」を宣言し、値は使う人ごと（この端末）に保存する。プロジェクトのファイルには入れない。
import { useSyncExternalStore } from "react";

/** One thing a person may switch in a panel: a button of its bar or an option. REG1: group, name, icon and description (ja / en) are all required, so the list can be searched and understood. */
export interface PanelSettingDef { key: string; kind: "button" | "option"; group: [string, string]; ja: string; en: string; icon: string; desc: [string, string]; /** default when never changed */ default: boolean }
const defs = new Map<string, PanelSettingDef[]>();
/** A panel (by its kind id) declares its settings. Plugins and apps may declare for their own panels. */
export function declarePanelSettings(panelId: string, list: PanelSettingDef[]): void { defs.set(panelId, list); }
export const panelSettingDefs = (panelId: string): PanelSettingDef[] => defs.get(panelId) ?? [];
export const panelTitleOf: Record<string, [string, string]> = { library: ["Library", "Library"], inspector: ["Inspector", "Inspector"], scope: ["Timeline", "Timeline"], header: ["Header", "Header"] };

const KEY = "nodebase-panel-prefs";
let cur: Record<string, Record<string, boolean>> = (() => { try { return JSON.parse(localStorage.getItem(KEY) ?? "{}"); } catch { return {}; } })();
const subs = new Set<() => void>();
let ver = 0;
const emit = () => { ver++; subs.forEach((f) => f()); };
export function getPanelPref(panelId: string, key: string): boolean {
  const v = cur[panelId]?.[key]; if (typeof v === "boolean") return v;
  return panelSettingDefs(panelId).find((d) => d.key === key)?.default ?? true;
}
export function setPanelPref(panelId: string, key: string, value: boolean): void {
  cur = { ...cur, [panelId]: { ...(cur[panelId] ?? {}), [key]: value } };
  try { localStorage.setItem(KEY, JSON.stringify(cur)); } catch { /* private mode */ }
  emit();
}
const OKEY = "nodebase-panel-order";
let order: Record<string, string[]> = (() => { try { return JSON.parse(localStorage.getItem(OKEY) ?? "{}"); } catch { return {}; } })();
/** The order of a panel's buttons (keys of its setting list). Defaults to the declared order; keys not in the saved list keep their declared place after it. */
export function panelOrder(panelId: string): string[] {
  const declared = panelSettingDefs(panelId).filter((d) => d.kind === "button").map((d) => d.key); const saved = (order[panelId] ?? []).filter((k) => declared.includes(k));
  return [...saved, ...declared.filter((k) => !saved.includes(k))];
}
export function setPanelOrder(panelId: string, keys: string[]): void { order = { ...order, [panelId]: keys }; try { localStorage.setItem(OKEY, JSON.stringify(order)); } catch { /* private mode */ } emit(); }
/** A panel's button bar: which element ids (data-testid) belong to which button key, so the order and the adjust mode can find them. */
const bars = new Map<string, Record<string, string[]>>();
export function declarePanelBar(panelId: string, keyToTestIds: Record<string, string[]>): void { bars.set(panelId, keyToTestIds); }
export const panelBar = (panelId: string): Record<string, string[]> => bars.get(panelId) ?? {};
/** CSS that puts a bar's buttons in the saved order (flex `order`); nothing is emitted for the default order. */
export function orderCss(panelId: string): string {
  const keys = panelOrder(panelId), decl = panelSettingDefs(panelId).filter((d) => d.kind === "button").map((d) => d.key); if (keys.join() === decl.join()) return "";
  const map = panelBar(panelId); return keys.flatMap((k, i) => (map[k] ?? []).map((id) => `[data-nb-bar="${panelId}"]>:is([data-testid="${id}"],:has(>[data-testid="${id}"])){order:${i}}`)).join("\n");
}
/** Back to the defaults (the Reset of the settings pop-up). */
export function resetPanelPrefs(panelId: string): void { order = Object.fromEntries(Object.entries(order).filter(([k]) => k !== panelId)); try { localStorage.setItem(OKEY, JSON.stringify(order)); } catch { /* private mode */ } const { [panelId]: _drop, ...rest } = cur; cur = rest; try { localStorage.setItem(KEY, JSON.stringify(cur)); } catch { /* private mode */ } emit(); }
const snap = () => ver;
/** Read several settings of one panel with one subscription (use when a panel has many). */
export function usePanelPrefs(panelId: string): (key: string) => boolean {
  useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, snap);
  return (key) => getPanelPref(panelId, key);
}
/** Read one setting and re-render when it changes. */
export function usePanelPref(panelId: string, key: string): boolean {
  useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, snap);
  return getPanelPref(panelId, key);
}

// The base panels' own settings (nothing app-specific).
const S = (key: string, kind: "button" | "option", group: [string, string], name: [string, string], icon: string, desc: [string, string]): PanelSettingDef => ({ key, kind, group, ja: name[0], en: name[1], icon, desc, default: true });
declarePanelSettings("library", [
  S("recent", "option", ["表示", "Show"], ["最近使った", "Recent"], "◷", ["最近使ったノードの欄", "The list of recently used nodes"]),
  S("favorites", "option", ["表示", "Show"], ["お気に入り", "Favourites"], "★", ["お気に入りのノードの欄", "The list of favourite nodes"])]);
declarePanelSettings("scope", [
  S("record", "button", ["記録", "Capture"], ["Record", "Record"], "●", ["記録（最大 60 秒）の切り替え", "Switch recording (up to 60 s)"]),
  S("auto", "button", ["記録", "Capture"], ["Auto", "Auto"], "⟳", ["周期の自動検出", "Detect the period automatically"]),
  S("trigger", "button", ["記録", "Capture"], ["Trigger", "Trigger"], "⤓", ["波形をトリガーで固定", "Hold the trace on a trigger"]),
  S("window", "button", ["記録", "Capture"], ["窓幅", "Window"], "↔", ["表示する時間の幅", "Width of time shown"]),
  S("pause", "button", ["表示", "View"], ["Pause", "Pause"], "⏸", ["表示の一時停止", "Pause the display"]),
  S("transform", "button", ["表示", "View"], ["Raw / 変換", "Raw / transform"], "ƒ", ["生・微分などの変換", "Raw, derivative and other transforms"]),
  S("robust", "button", ["表示", "View"], ["Robust", "Robust"], "⌇", ["外れ値を除いて縦軸を決める", "Ignore outliers on the vertical axis"]),
  S("mode", "button", ["表示", "View"], ["表示の種類", "Chart mode"], "▦", ["重ね・積み上げ・周期重ね・ヒートマップ・スペクトル", "Overlay, stack, cycle fold, heat map, spectrum"]),
  S("expand", "button", ["表示", "View"], ["拡大", "Expand"], "⤢", ["Timeline を大きく表示", "Show the Timeline larger"]),
  S("export", "button", ["書き出し", "Export"], ["CSV・PNG", "CSV / PNG"], "⇩", ["表示中の線を CSV または画像で保存", "Save the shown lines as CSV or an image"])]);
declarePanelSettings("inspector", [S("search", "option", ["表示", "Show"], ["検索欄", "Search field"], "⌕", ["パラメータを検索する欄", "Field to search the parameters"])]);

declarePanelSettings("header", [
  S("mode", "button", ["実行", "Run"], ["モード", "Mode"], "◐", ["シミュレーション・機器・両方の切り替え", "Switch between simulation, device and both"]),
  S("undo", "button", ["編集", "Edit"], ["元に戻す", "Undo"], "↶", ["直前の操作を取り消す", "Undo the last action"]),
  S("redo", "button", ["編集", "Edit"], ["やり直す", "Redo"], "↷", ["取り消した操作をやり直す", "Redo an undone action"]),
  S("run", "button", ["実行", "Run"], ["実行 / 一時停止", "Run / Pause"], "⏸", ["シミュレーションの実行と一時停止", "Run or pause the simulation"]),
  S("step", "button", ["実行", "Run"], ["1 ステップ", "Step"], "⏭", ["1 ステップだけ進める", "Advance one step"]),
  { ...S("lang", "button", ["表示", "View"], ["言語", "Language"], "A", ["日本語 / English の切り替え", "Switch Japanese / English"]), default: false },
  S("prefs", "button", ["表示", "View"], ["Preferences", "Preferences"], "⚙", ["設定画面を開く", "Open the preferences"]),
  { ...S("theme", "button", ["表示", "View"], ["ライト / ダーク", "Light / Dark"], "☀", ["見た目の明暗の切り替え", "Switch light and dark"]), default: false },
  S("open", "button", ["ファイル", "File"], ["開く", "Open"], "⤒", ["ファイルを開く", "Open a file"]),
  S("save", "button", ["ファイル", "File"], ["保存", "Save"], "⤓", ["ファイルに保存", "Save to a file"]),
  S("group", "button", ["編集", "Edit"], ["グループ", "Group"], "⧉", ["選択をグループにまとめる", "Group the selection"]),
  S("ungroup", "button", ["編集", "Edit"], ["解除", "Ungroup"], "⧈", ["グループを解除する", "Ungroup"])]);
