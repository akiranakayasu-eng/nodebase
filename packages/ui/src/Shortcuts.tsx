import { tr, useLang } from "./i18n";

/** The shortcuts and tips that used to be scattered over tooltips, in one place (Help tab). Nothing app-specific. */
const ROWS: [string, string, string][] = [
  ["Ctrl/Cmd + ,", "Preferences を開く", "Open Preferences"],
  ["Ctrl/Cmd + Shift + E", "UI 調整モード（ボタンの並べ替え・非表示）", "Adjust UI mode (reorder / hide buttons)"],
  ["Ctrl/Cmd + Z / Shift + Z", "元に戻す / やり直す", "Undo / Redo"],
  ["Ctrl/Cmd + C / V / D", "コピー / 貼り付け / 複製", "Copy / Paste / Duplicate"],
  ["Ctrl/Cmd + A", "ノードをすべて選ぶ", "Select all nodes"],
  ["Ctrl/Cmd + G / Shift + G", "グループにする / 解除", "Group / Ungroup"],
  ["Home", "ノード全体を表示", "Fit all nodes"],
  ["Shift + M", "ミニマップの表示切替", "Toggle the minimap"],
  ["Esc", "メニュー・設定・拡大表示を閉じる", "Close menus, settings, enlarged views"],
  ["選択中のタブをクリック", "パネルを畳む（畳んだ帯は、どこをクリックしても開く）", "Click the selected tab: fold the panel (click a folded strip anywhere to open it)"],
  ["Ctrl/Cmd + タブをクリック", "ほかのパネルをすべて畳む（もう一度で開く。⋯ →「すべて開く」でも）", "Ctrl/Cmd + click a tab: fold all other panels (again to open; or ⋯ → Expand all)"],
  ["タブをダブルクリック", "そのパネルを最大化 / 元に戻す", "Double-click a tab: maximize / restore"],
  ["タブをドラッグ", "パネルの端へ落とすと新しい欄、中央へ落とすとタブとして移動。畳んだ帯の端へ落とすと隣に帯が並ぶ", "Drag a tab: drop on a panel edge for a new area, on the middle to move it as a tab; on the edge of a folded strip to add a strip beside it"],
  ["境界をドラッグ", "パネルの大きさを変える（ダブルクリックで半々、Ctrl で区切りの良い比率、Shift で揃った境界も一緒に）", "Drag a divider: resize (double-click: even split, Ctrl: snap to round ratios, Shift: move aligned dividers too)"],
];
export function Shortcuts() {
  useLang();
  return <div data-testid="help-shortcuts" style={{ padding: "var(--nb-space-3)", display: "grid", gridTemplateColumns: "minmax(9rem, 36%) 1fr", columnGap: "var(--nb-space-3)", rowGap: "var(--nb-space-1)", fontSize: "var(--nb-font-body)", borderTop: "var(--nb-border-w) solid var(--nb-line)", marginTop: "var(--nb-space-2)" }}>
    <b style={{ gridColumn: "1 / -1", color: "var(--nb-muted)", fontSize: "var(--nb-font-section)", textTransform: "uppercase" }}>{tr("ショートカットとヒント", "Shortcuts and tips")}</b>
    {ROWS.map(([k, ja, en]) => <div key={k} style={{ display: "contents" }}><span style={{ fontVariantNumeric: "tabular-nums", color: "var(--nb-fg)" }}>{k}</span><span style={{ color: "var(--nb-muted)" }}>{tr(ja, en)}</span></div>)}
  </div>;
}
