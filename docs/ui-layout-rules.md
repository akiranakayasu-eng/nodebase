# UI の欄・ボタンの規則 / Field and button rules

[日本語](#日本語) | [English](#english)

## 日本語
2026-12-14 Akira さん決定。基盤（packages/ui）の見た目の規則。アプリ名・アプリ固有の処理は入れない（プラグインはこの規則どおりに作る）。
1. **LAB1 ラベル左・操作右の 1 行**: パラメータ欄は「左にラベル、同じ行の右にボタン・スライダー・数値」。ラベルの上に操作を縦積みしない。プラグインは `<div class="nb-row"><span class="nb-label">…</span><操作></div>` で作る。
2. **ラベルは短く**: 12 文字以内を目安（`.nb-label` は省略表示）。長い説明はツールチップに。
3. **ラベル列の幅をそろえる**: 同じパネルの行は同じ列幅（`.nb-row` の `--nb-label-w`）。
4. **BTN1 ボタンがボタンに見える**: 地の色を周囲より明るくし、枠をつけ、ホバー・押下で変え、無効は薄くし、主操作（開始・実行）は強調色（`class="nb-primary"`）にする。暗い地に枠だけにしない。
5. **凡例の幅**: Timeline の凡例の右端はドラッグで幅を変えられる（After Effects のレイヤー一覧と同じ。最小 120・最大 360、ダブルクリックで既定、幅は保存）。
6. **BTN2 ボタン・切り替え・選択式を見た目で分ける**（2026-12-14 Akira さん決定）: 押すと 1 回動作する**ボタン**（`ActionButton`: 浮いた見た目）、入／切の**切り替え**（`ToggleButton`: 切のときは平ら、入のときは強調色で塗り、左のランプが点灯）、3 種以上から選ぶ**選択式**（`ChoiceButton`: 浮いた見た目＋右に ▾ の区切り。**クリック（または Enter・↓）で一覧が開き、一覧から選ぶ。クリックだけで値は切り替わらない**（2026-12-14 Akira さん決定））。部品は `packages/ui/src/Controls.tsx`、各部品は `data-kind`（action / toggle / choice）を持つ。Timeline のバー・凡例・Inspector の上部に適用済み。ui-core の部品にも同じ規則を取り込む（ui-core の版上げで）。
7. **STAB1 ボタンを押しても UI の場所は動かない**（2026-12-15 Akira さん絶対ルール。「ボタンを押すことで UI の場所がコロコロ変わるのは UI として失格」）: 操作・状態・選択・時間の経過で、他の部品の位置・大きさ・段の数が変わってはならない。(a) 変わる数字は等幅数字（`tabular-nums`）で、最大の桁数ぶんの最小幅を確保する。(b) 状態で文字が変わるボタン（停止／再開 など）と選択式は、候補のうち最も広いものの幅に固定する（`Fixed`、`ChoiceButton` は自動）。(c) 状態で使えなくなる部品は**消さずに無効（薄く）にして場所を空けておく**。(d) 長さの変わる文字（ノード名など）は専用の行か枠に入れ、あふれは「…」で省略し、ほかの部品を押しのけない。(e) 段の折り返しは**パネルの幅だけ**で決まり、操作や状態では決まらない。押したボタン自体が逃げるのも失格。動いてよいのは、ユーザーが頼んだ変化だけ: パネルの開閉、ウィンドウ幅の変更、分割線のドラッグ、ズーム・パン、一覧（ログ・Recent）の末尾への追加（既存の部品は動かさない）。押して出る一覧や小窓は**重ねて表示**し、下を押し下げない（Choice の一覧は重ね表示済み）。試験: `criteria.mjs` の STAB1（幅 900・1400、操作の前後で全部品の座標が不変）。
試験: `apps/shell/scripts/criteria.mjs` の LAB1・BTN1・BTN2・TL4（CI で ✓/✗）。

## English
Decided by Akira, 2026-12-14. Look rules for the base (packages/ui). The base never gets app names or app-specific logic; plugins follow these rules.
1. **LAB1 Label left, control right, one row**: a parameter field is "label on the left, button/slider/number on the right of the same row". Never stack the control under its label. Plugins build `<div class="nb-row"><span class="nb-label">…</span><control></div>`.
2. **Short labels**: about 12 characters or fewer (`.nb-label` truncates). Put long text in a tooltip.
3. **Aligned label column**: rows in one panel share the label column width (`--nb-label-w` on `.nb-row`).
4. **BTN1 A button must look like a button**: a background lighter than its surroundings, a border, hover and pressed states, a faded disabled state, and an accent colour for the main action (`class="nb-primary"`). Never a dark fill with only an outline.
5. **Legend width**: the right edge of the Timeline legend is draggable (like After Effects' layer list; min 120, max 360, double-click for the default, width is saved).
6. **BTN2 Tell buttons, toggles and choices apart at a glance** (Akira, 2026-12-14): a **button** does something once when pressed (`ActionButton`: raised); a **toggle** is on / off (`ToggleButton`: flat when off, filled with the accent colour and a lit dot when on); a **choice** picks one of three or more (`ChoiceButton`: raised with a ▾ tab on the right; **a click (or Enter/↓) opens the list and picks from it; a click alone never changes the value**. Never make a three-or-more choice a step-only button. Components: `packages/ui/src/Controls.tsx`, each with `data-kind` (action / toggle / choice). Applied to the Timeline bar, legend and the top of the Inspector. ui-core widgets take the same rule (with a ui-core version bump).
7. **STAB1 Pressing a button never moves the UI** (Akira, 2026-12-15, hard rule: "a UI whose places keep changing when you press a button is a failed UI"): no action, state, selection or passing time may change the position, size or row count of any other control. (a) Changing numbers use tabular numerals with a min-width for the largest digit count. (b) A button whose text changes with state (Pause / Run) and every choice control is sized to its widest option (`Fixed`; `ChoiceButton` does it itself). (c) A control that is unavailable in a state is **disabled (dimmed), not removed**, so its place stays. (d) Variable-length text (node names) lives in its own row or box and is ellipsised; it never pushes other controls. (e) Row wrapping depends on the **panel width only**, never on an action or state. A pressed button that itself moves away also fails. Only changes the user asked for may move things: opening/closing a panel, resizing the window, dragging a divider, zoom/pan, appending to the end of a list (log, Recent; existing items stay). Lists and pop-ups opened by a press are **overlaid**, never pushing content down. Test: STAB1 in `criteria.mjs` (widths 900 and 1400; every control keeps its coordinates before and after each action).
Tests: LAB1, BTN1, BTN2 and TL4 in `apps/shell/scripts/criteria.mjs` (✓/✗ in CI).
