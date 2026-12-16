// The Header panel's own button: Stop all stays at hand in the tab row even when the header is folded. Neutral: no app names.
import type { PanelAction } from "../../core/src";

export const STOP_ALL_EVENT = "nodebase:stop-all";
export function headerActions(): PanelAction[] {
  return [{ id: "stop-all", icon: "■", ja: "すべて止める（シミュレーションと機器）", en: "Stop everything", run: () => window.dispatchEvent(new Event(STOP_ALL_EVENT)) }];
}
