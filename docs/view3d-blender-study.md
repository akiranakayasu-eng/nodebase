# Blender sidebar & navigation gizmo study → ui-core plan (v0)
[日本語](#日本語) | [English](#english)

Sources read 2026-12-29 (Blender manual "latest", 5.x; three.js `ViewHelper.js` on GitHub). Blender is GPL: **design only, no code copied**. Rerun was not re-read in this session (host blocked); see the 12/15 Rerun study.
出典（2026-12-29 に読んだもの）: Blender マニュアル latest（Sidebar / Regions / Tabs & Panels / Navigation / Introduction / Viewport Gizmos）、three.js ViewHelper.js。Blender は GPL のためコードは複製しない。Rerun はこのセッションでは読めず（ホスト不許可）、12/15 の調べを参照。

## 日本語
### 1. Blender で分かったこと
**サイドバー（N パネル）**: 右端のリージョン。N で開閉、左端ドラッグで幅変更、幅 0 まで縮めると隠れ、小さな矢印で戻せる。右端にタブ（Item / Tool / View …）、タブの中にパネル、パネルは見出しクリックで折りたたみ（A キー、Ctrl＋クリックで他を全部閉じる、見出しをなぞって複数開閉）。パネルは右端のつまみ（::::）で順番を入れ替え、ピンで別タブでも出しっぱなしにできる。Ctrl＋ホイールでタブ切替。Ctrl-F で設定の検索（一致するパネルを強調、他は灰色）。View タブは「そのビューだけ」の設定（焦点距離、クリップ、ロック）。
**ナビゲーション gizmo（右上）**: 上に軸の球（X/Y/Z と反対側）。ドラッグで回転、軸の球クリックでその軸の視点、**同じ軸をもう一度クリックで反対側**。下に 4 つのボタン: ズーム（ドラッグ）、パン（ドラッグ）、カメラビュー切替、投影（透視／平行）切替。Home = Frame All（全体表示）、テンキー . = Frame Selected、5 = 透視／平行、1/3/7、9 で反対側、4 6 8 2 で 15° 回転、Shift＋テンキー 4/6 で Roll。gizmo 全体は Header の「Gizmos」で表示切替。
### 2. いまの基盤（ui 0.115 / ui-model）との差
| 項目 | Blender | 基盤（attachViewport3D + domViewGizmo） | 差 |
|---|---|---|---|
| 軸の球・ドラッグ回転・クリックで軸視点 | あり | あり | なし |
| 同じ軸の再クリックで反対側 | あり | なし | **足す** |
| ズーム／パンのつまみ（gizmo 下） | あり | なし（ホイール・Shift のみ。タッチ・トラックパッドなしだと届かない） | **足す** |
| 透視／平行のボタン | あり | キー 5 のみ | **足す** |
| 全体表示（Frame All）／ズームのリセット | Home | Home = 初期視点のみ。全体を収める Fit なし | **Fit を足す**（アプリが `bounds()` を渡す） |
| 選択を表示（Frame Selected） | . | あり | なし |
| 視点切替のアニメーション | あり（滑らか） | 瞬時 | 足す（約 0.25 秒、動きを減らす設定で瞬時） |
| 右ドラッグでパン | （MMB/Shift） | 旧 attachView3D にあり、新はなし | 旧→新の移行で差。新は右ドラッグ＝パンを足す |
| Roll（傾け） | あり | なし | 後回し（演出用途が少ない） |
| カメラビュー | あり | なし | アプリのプラグインの口だけ用意 |
| サイドバー | N、タブ、パネル、折りたたみ、ピン、検索、リサイズ | なし（Overlays の横開きサブメニューのみ） | **作る** |
| gizmo 表示切替 | Header の Gizmos | なし | 設定に 1 つ |
three.js ViewHelper（MIT）は軸の球クリックで視点を切り替える補助部品で、秒 2π ラジアンで補間する。ボタン類（ズーム・パン）は持たない。
### 3. 5 系統の現状（nodebase main 200a0fa）
| 系統 | 使っている物 | 載せ替え |
|---|---|---|
| nagi swarmview / tube3d（actuator） | attachView3D（旧） | 新へ |
| lighting stagePanel | attachView3D（旧） | 新へ |
| stage3d panel | attachView3D（旧） | 新へ |
| choreo view3d | attachView3D（旧） | 新へ |
| Blender 風 | attachViewport3D + domViewGizmo（使っているのは hand-model だけを確認。nodebase 内の 4 系統は未使用） | これが標準 |
→ 標準は 1 つ（attachViewport3D + gizmo + サイドバー）。旧 `attachView3D` は新を呼ぶ薄い互換にして、次の版で非推奨にする（アプリ側の複製・独自視点操作は不可、指示 8）。
### 4. 設計案（ui-core / nodebase）
- **`attachViewport3D` に追加**: `bounds()`（全体の球）→ `fit()` と Home キー／ボタン、`rightButton: "pan"`、視点切替の補間 `ease`。**`domViewGizmo` に追加**: 同じ軸の再クリックで反対側、下にズーム・パン・投影の 3 ボタン（ドラッグ式、場所固定）、`fit` ボタン、`gizmos: false` で非表示。
- **`domSidebar`（新・ui パッケージ）**: ビューの右端に**重ねて**出す領域（下の部品を動かさない＝STAB1）。N で開閉、左端ドラッグで幅（最小 200・最大 480、保存）、開閉は小さな矢印でも。右端に縦のタブ、タブごとにパネル、見出しクリックで折りたたみ（状態は保存）、Ctrl＋クリックで他を閉じる。行の種類は既存の `OverlayItem`（切替・スライダー・色・ボタン・ラジオ）をそのまま使う＝Skeleton Lab の View メニューや nagi の設定は**データのまま移せる**。パネルは `registerSidebarPanel({ id, tab, title, order, items })` でアプリ・プラグインが登録（基盤はアプリを知らない）。タブ名は View（このビューの設定）、Layers（表示する層）の 2 つを標準にし、アプリは足せる。ピン・検索・並べ替えは第 2 段。
- **試験（基盤側）**: 3D ビューは gizmo・Fit・Home・ズーム／パンつまみが効く、サイドバーの開閉・タブ切替・折りたたみで他の部品の座標が不変（幅 900・1400）。
- **版**: ui-model と ui を上げる（互換あり）。アプリは版を固定して取り込む。

## English
### 1. What Blender does
**Sidebar (N panel)**: a region on the right. N toggles it; drag its left edge to resize; shrink it to nothing to hide, a small arrow brings it back. Tabs on its edge (Item / Tool / View …), panels inside a tab, collapse by clicking the header (A key; Ctrl-click collapses all others; dragging across headers toggles many). Reorder panels by the grip on the header; pin a panel so it stays when you switch tabs; Ctrl-wheel switches tabs; Ctrl-F searches settings (matches highlighted, the rest greyed). The View tab holds settings of that one viewport only.
**Navigation gizmo (top right)**: axis balls (X/Y/Z and the opposite ends). Drag = orbit; click an axis = view along it; **click the same axis again = the opposite side**. Four buttons below: zoom (drag), pan (drag), camera view, projection (perspective / orthographic). Home = Frame All, numpad "." = Frame Selected, 5 = projection, 1/3/7, 9 = opposite, 4 6 8 2 = 15° steps, Shift+numpad 4/6 = roll. The whole gizmo is toggled from the header's Gizmos popover.
### 2. Gap to the base today
See the table above (Japanese section): missing in the base are **re-click for the opposite side, zoom / pan handles, a projection button, a real Fit (Frame All; Home today only returns to the initial view), animated view changes, right-drag pan (the legacy view had it), and the sidebar**. Roll and camera view are deferred (camera view only gets a plugin slot).
### 3. Five systems today
Four panels still use the legacy `attachView3D` (actuator swarmview / tube3d, lighting stagePanel, stage3d panel, choreo view3d); the Blender-like `attachViewport3D` + `domViewGizmo` is the one to keep. Plan: legacy `attachView3D` becomes a thin wrapper over the new one, deprecated next version; apps keep no camera code of their own (instruction 8).
### 4. Proposed design
- **`attachViewport3D`**: add `bounds()` → `fit()` (Fit button and Home key), `rightButton: "pan"`, eased view changes. **`domViewGizmo`**: same-axis re-click = opposite side; zoom / pan / projection handles below it (drag, fixed places); a Fit button; `gizmos: false` to hide.
- **`domSidebar`** (new, in `@nodebase/ui`): a region **overlaid** on the view's right edge (nothing below it moves: STAB1). N toggles; the left edge resizes (200–480, saved); a small arrow reopens it; vertical tabs on its edge; collapsible panels (state saved; Ctrl-click collapses the others). Rows reuse the existing `OverlayItem` kinds (toggle, slider, colour, action, radio), so Skeleton Lab's View menu and nagi's settings move over **as data**. Apps and plugins register panels with `registerSidebarPanel({ id, tab, title, order, items })`; the base knows no app. Standard tabs: View (this viewport) and Layers; apps may add more. Pin, search and reordering come in a second step.
- **Tests (base side)**: gizmo, Fit, Home and zoom / pan handles work on every 3D view; opening, tab switching and collapsing keep every other control's coordinates (widths 900 and 1400).
- **Versions**: bump ui-model and ui (compatible); apps pin the version.
