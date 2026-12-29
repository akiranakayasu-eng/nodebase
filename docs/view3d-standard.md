# 3D / plan view standard operation
[日本語](#日本語) | [English](#english)

## 日本語
**どの 3D View も、アプリの作りに関係なく、同じ操作が効く**（Akira さん決定 12/19、ui-core の共通仕様）。アプリ側に視点操作を書かず、基盤の `attachView3D`（`@nodebase/ui-model`）を呼ぶだけにする。
- ドラッグ = 回転（下へドラッグで見上げる。縦は ±89°）。ホイール／ピンチ = ズーム。Shift＋ドラッグ／中ボタン／右ボタン／2 本指 = パン。ダブルクリック = Home（初期視点）。
- 視点ボタン（Home / Top / Front / Side）を持つ View は、ボタンで `reset()` する。ボタンの位置は動かさない。
- 単体の 2 面図（平面図・側面図）は `attachView2D`: ホイール = カーソルを中心にズーム、ドラッグ = パン、ダブルクリック = Home。
- クリックで選ぶ View は、ドラッグの直後のクリックを `consumeMoved()` で無視する。
- 使い方（3D）: `const ctl = attachView3D(canvas, { base: () => 今の自動カメラ, size: () => 短辺px, onHome: () => … })`、描くとき `ctl.user() ?? 自動カメラ`。three.js なら `user()` を camera に反映する。
- 試験: 基盤側の画面試験（lighting の STAGE3D）で、回転・見上げ・ズーム・パン・Home・ボタン不動を確かめる。アプリは 3D View を登録するだけで同じ操作になる。アプリ内に独自の視点操作を作らない（指示 8 項）。


### Blender 風の操作（選んで使う。Akira さん 2026-12-21）
`attachViewport3D`: 中ボタン・左・Alt＋左ドラッグ = 回転、Shift = パン、Ctrl = ズーム。トラックパッド 2 本指 = 回転（Shift パン、Ctrl／ピンチ ズーム）。ホイール = ズーム。ポインタが乗っている View で 1/3/7（Ctrl で反対側）、9 反転、4 6 8 2 で 15° 回転（Ctrl でパン）、5 平行／透視、+ − ズーム、Home で全体表示（`bounds()` を渡したとき。なければ初期視点）、. で選択を表示。ダブルクリック = 初期視点。右ドラッグ = パン（`rightButton: "pan"` を渡したとき）。視点切替は滑らかに動く（`easeMs`）。隅は `domOverlayMenu` と `domViewGizmo`（既定は右上。`align: "left"` で左上に置ける）。gizmo は軸の球（同じ軸をもう一度押すと反対側）と、下にズーム・移動（ドラッグ）・透視／平行・全体表示のつまみを持つ。調べと計画: `docs/view3d-blender-study.md`。

## English
**Every 3D view behaves the same, whatever the app** (Akira's decision 12/19; common ui-core spec). Apps do not write camera controls; they call the base's `attachView3D` (`@nodebase/ui-model`).
- Drag = orbit (drag down to look up; pitch ±89°). Wheel / pinch = zoom. Shift-drag / middle / right button / two fingers = pan. Double-click = Home.
- A view with view buttons (Home / Top / Front / Side) calls `reset()` from the button; buttons never move.
- A standalone plan or side view uses `attachView2D`: wheel = zoom about the cursor, drag = pan, double-click = Home.
- A view that selects on click ignores the click that ends a drag with `consumeMoved()`.
- Usage (3D): `const ctl = attachView3D(canvas, { base: () => currentAutoCamera, size: () => shortSidePx, onHome: () => … })`; draw with `ctl.user() ?? autoCamera`. With three.js, apply `user()` to the camera.
- Tests: the base's browser test (lighting STAGE3D) checks orbit, look-up, zoom, pan, Home and fixed buttons. An app only registers its 3D view; no app-side camera code (instruction 8).

### Blender-like operation (opt-in; Akira 2026-12-21)
`attachViewport3D`: middle, left or Alt+left drag orbits, Shift pans, Ctrl zooms. Two-finger trackpad scroll orbits (Shift pans, Ctrl / pinch zooms). Mouse wheel zooms. On the view under the pointer: 1/3/7 (Ctrl = opposite side), 9 flip, 4 6 8 2 turn 15° (Ctrl pans), 5 ortho / perspective, + - zoom, Home = Fit the whole scene (when `bounds()` is given; otherwise the home view), "." = frame the selection. Double-click = home view. Right-drag = pan (with `rightButton: "pan"`). View changes glide (`easeMs`). Corner: `domOverlayMenu` and `domViewGizmo` (top right by default; `align: "left"` for the top left). The gizmo has axis balls (click the axis already shown = the opposite side) and, below them, zoom and pan (drag), perspective / orthographic and Fit handles. Study and plan: `docs/view3d-blender-study.md`.

### Sidebar (N panel) / サイドバー
日本語: `domSidebar`（`@nodebase/ui`）。開いている間ホストの CSS 変数 `--nb-sidebar-w`（閉じると 0）が入る（公開の約束）。パネルは `SidebarPanel`（`defaults` で「初期値」行）、開閉は `onOpen`。English: `domSidebar` (`@nodebase/ui`). While open it sets `--nb-sidebar-w` on the host (0 when closed; a public contract). Panels are `SidebarPanel` (`defaults` gives a Defaults row); `onOpen` reports open / close.
