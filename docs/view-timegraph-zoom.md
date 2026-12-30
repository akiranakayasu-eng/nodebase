# Zoom and pan for time-axis graphs / 時間軸グラフの拡大縮小・移動（設計案）

[日本語](#日本語) | [English](#english)

## 日本語
**対象**: GraphEditor（カーブ編集）、Scope、Voltage（nagi）、HeatChart（時間×チャンネル）、EventLanes。いずれも今は固定の範囲で、拡大縮小・移動ができない。
**難しい点**: 横（時間）と縦（値）は単位が違うので、絵のビューのように縦横を同じ倍率にすると使えない。Blender の Graph Editor のように縦横を別々に扱う。
**案 A（おすすめ）**: Blender の Graph Editor と同じ。ホイール＝カーソル位置を中心に縦横とも拡大縮小、Ctrl+ホイール＝横に移動、Shift+ホイール＝縦に移動、Ctrl+中ボタンドラッグ＝縦横を別々に拡大縮小、中ボタンドラッグ＝移動、Home＝全体表示（時間窓と値の範囲に合わせる）。角のつまみは「横ズーム」「縦ズーム」「移動」「Fit」の 4 つ。共通部品 `attachViewport2D` に縦横別の倍率（`zoomX`・`zoomY`）を足して使う。
**案 B**: 縦横同じ倍率（絵のビューと同じ）。実装は最小だが、値だけ大きく見る使い方ができない。
**共通**: 操作で他の部品は動かさない（重ね表示）。Scope・Voltage は時間窓が流れるので、Home で「いまの窓に合わせる」。画面試験は PICTUREOPS と同じ形で追加する。

## English
**Scope**: GraphEditor (curve editor), Scope, Voltage (nagi), HeatChart (time × channel), EventLanes. All have a fixed range today and cannot zoom or pan.
**Difficulty**: time (x) and value (y) have different units, so one uniform scale as in picture views is not usable. Treat x and y separately, like Blender's Graph Editor.
**Option A (recommended)**: as Blender's Graph Editor. Wheel = zoom both axes at the cursor, Ctrl+wheel = pan horizontally, Shift+wheel = pan vertically, Ctrl+MMB drag = zoom x and y independently, MMB drag = pan, Home = View All (fits the time window and the value range). Four corner handles: horizontal zoom, vertical zoom, pan, Fit. Adds separate `zoomX` / `zoomY` to the shared `attachViewport2D`.
**Option B**: uniform scale (as picture views). Smallest change, but you cannot magnify only the values.
**Both**: no other part moves (overlaid handles). Scope and Voltage have a moving time window, so Home means "fit the current window". Screen tests follow the PICTUREOPS pattern.
