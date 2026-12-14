# UI の欄・ボタンの規則 / Field and button rules

[日本語](#日本語) | [English](#english)

## 日本語
2026-12-14 Akira さん決定。基盤（packages/ui）の見た目の規則。アプリ名・アプリ固有の処理は入れない（プラグインはこの規則どおりに作る）。
1. **LAB1 ラベル左・操作右の 1 行**: パラメータ欄は「左にラベル、同じ行の右にボタン・スライダー・数値」。ラベルの上に操作を縦積みしない。プラグインは `<div class="nb-row"><span class="nb-label">…</span><操作></div>` で作る。
2. **ラベルは短く**: 12 文字以内を目安（`.nb-label` は省略表示）。長い説明はツールチップに。
3. **ラベル列の幅をそろえる**: 同じパネルの行は同じ列幅（`.nb-row` の `--nb-label-w`）。
4. **BTN1 ボタンがボタンに見える**: 地の色を周囲より明るくし、枠をつけ、ホバー・押下で変え、無効は薄くし、主操作（開始・実行）は強調色（`class="nb-primary"`）にする。暗い地に枠だけにしない。
5. **凡例の幅**: Timeline の凡例の右端はドラッグで幅を変えられる（After Effects のレイヤー一覧と同じ。最小 120・最大 360、ダブルクリックで既定、幅は保存）。
試験: `apps/shell/scripts/criteria.mjs` の LAB1・BTN1・TL4（CI で ✓/✗）。

## English
Decided by Akira, 2026-12-14. Look rules for the base (packages/ui). The base never gets app names or app-specific logic; plugins follow these rules.
1. **LAB1 Label left, control right, one row**: a parameter field is "label on the left, button/slider/number on the right of the same row". Never stack the control under its label. Plugins build `<div class="nb-row"><span class="nb-label">…</span><control></div>`.
2. **Short labels**: about 12 characters or fewer (`.nb-label` truncates). Put long text in a tooltip.
3. **Aligned label column**: rows in one panel share the label column width (`--nb-label-w` on `.nb-row`).
4. **BTN1 A button must look like a button**: a background lighter than its surroundings, a border, hover and pressed states, a faded disabled state, and an accent colour for the main action (`class="nb-primary"`). Never a dark fill with only an outline.
5. **Legend width**: the right edge of the Timeline legend is draggable (like After Effects' layer list; min 120, max 360, double-click for the default, width is saved).
Tests: LAB1, BTN1 and TL4 in `apps/shell/scripts/criteria.mjs` (✓/✗ in CI).
