# NumberBox（数値ボックスと既定値リセット） / Number box with reset-to-default

## 使い方 / Usage
```tsx
import { NumberBox } from "@nodebase/ui";
<NumberBox name="level" value={v} defaultValue={0.5} min={0} max={1} onCommit={setV} />
```
- `defaultValue` を渡すと ↺ が有効になる（値が既定値と違うとき）。渡さないと ↺ は常に無効（位置は同じ）。/ Pass `defaultValue` to enable ↺ when the value differs; without it ↺ stays disabled (same position).
- ドラッグ・クリックで入力・矢印キー・右クリックメニュー・ダブルクリック／Ctrl+クリックで既定値。/ Drag, click to type, arrows, context menu, double/Ctrl-click resets.
- 位置不変: ↺ は常に `var(--nb-ctl-h)` 角で固定。試験 NUMRESET。/ Position-invariant: ↺ is always one `--nb-ctl-h` square. Criterion NUMRESET.

## まだ対応していない欄 / Not covered yet
- `SensePanel` の感度など、`TextField` を数値に使っている欄 / numeric `TextField`s (e.g. sensitivity in SensePanel)
- `ScrubLabel` のドラッグ値（ノード上のラベル。値の欄は NumberBox） / ScrubLabel drag labels
- 既定値が不明なピン（`PinV.def` なし）: ↺ は無効のまま / pins without a known default (↺ stays disabled)
- Timeline パネルの数値、Preferences の拡大率スライダー / Timeline panel numbers, Preferences scale slider
- 各アプリ独自の数値欄（アプリ側で置き換える） / app-own number fields (apps swap them)
- スライダー＋数値＋↺ の合成部品（Bubble Display の要望）は次の版 / combined slider + number + ↺ (requested by Bubble Display) is next
