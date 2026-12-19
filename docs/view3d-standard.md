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

## English
**Every 3D view behaves the same, whatever the app** (Akira's decision 12/19; common ui-core spec). Apps do not write camera controls; they call the base's `attachView3D` (`@nodebase/ui-model`).
- Drag = orbit (drag down to look up; pitch ±89°). Wheel / pinch = zoom. Shift-drag / middle / right button / two fingers = pan. Double-click = Home.
- A view with view buttons (Home / Top / Front / Side) calls `reset()` from the button; buttons never move.
- A standalone plan or side view uses `attachView2D`: wheel = zoom about the cursor, drag = pan, double-click = Home.
- A view that selects on click ignores the click that ends a drag with `consumeMoved()`.
- Usage (3D): `const ctl = attachView3D(canvas, { base: () => currentAutoCamera, size: () => shortSidePx, onHome: () => … })`; draw with `ctl.user() ?? autoCamera`. With three.js, apply `user()` to the camera.
- Tests: the base's browser test (lighting STAGE3D) checks orbit, look-up, zoom, pan, Home and fixed buttons. An app only registers its 3D view; no app-side camera code (instruction 8).
