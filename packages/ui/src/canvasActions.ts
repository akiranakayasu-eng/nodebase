// The Canvas panel's own buttons (shown at the right of its tab row by a host that supports panel actions). Neutral: no app names.
import type { PanelAction } from "../../core/src";
import { GRID_SIZES, getViewPrefs, setViewPrefs } from "./viewPrefs";

export function canvasActions(): PanelAction[] {
  const p = getViewPrefs(); const send = (n: string) => window.dispatchEvent(new Event(n));
  return [
    { id: "fit", icon: "⤢", ja: "全体表示 (Home)", en: "Fit all (Home)", run: () => send("nodebase:fit-all") },
    { id: "autolayout", icon: "⇉", ja: "自動整理（選択中だけ、なければ全体）", en: "Auto layout (selected nodes, or all)", run: () => send("nodebase:auto-layout") },
    { id: "focus", icon: "◎", ja: "選んだノードの近くだけ表示（右クリックの代わりに押すたび 2 → 1 → 3 → 切）", en: "Show only near the selection (press: 2 → 1 → 3 → off hops)", pressed: p.focus > 0, run: () => { const f = getViewPrefs().focus; setViewPrefs({ focus: f === 0 ? 2 : f === 2 ? 1 : f === 1 ? 3 : 0 }); } },
    { id: "minimap", icon: "▣", ja: "ミニマップの表示 / 非表示 (Shift+M)", en: "Minimap on / off (Shift+M)", pressed: p.minimap, run: () => setViewPrefs({ minimap: !getViewPrefs().minimap }) },
    { id: "grid", icon: "▦", ja: "背景グリッドの表示 / 非表示", en: "Background grid on / off", pressed: p.grid, run: () => setViewPrefs({ grid: !getViewPrefs().grid }) },
    { id: "gridsize", icon: "⌗", ja: `グリッド間隔: ${p.gridSize}（押すと切り替え）`, en: `Grid size: ${p.gridSize} (press to change)`, run: () => { const i = GRID_SIZES.indexOf(getViewPrefs().gridSize as never); setViewPrefs({ gridSize: GRID_SIZES[(i + 1) % GRID_SIZES.length] }); } },
    { id: "snap", icon: "⊡", ja: "グリッドにスナップ（Shift を押している間は反転）", en: "Snap to grid (hold Shift to invert)", pressed: p.snap, run: () => setViewPrefs({ snap: !getViewPrefs().snap }) },
  ];
}
