# @nodebase/cad

[日本語](#日本語) | [English](#english)

## 日本語
アプリに簡単な 3D CAD（ソリッドの足し引きと丸め）を持たせるための基盤パッケージです。形の意味（何の部品か）は知らず、一般的な操作だけを行います。

- **レシピ（`nodebase.cad/1`）**: 名前の付いたノードの一覧。ノードは操作 1 つ（点を通る閉じたスプライン断面のロフト、球、円柱、半空間、和・差・積、点の近くの辺の丸め、修復）。`outputs` の各ノードが 1 つのメッシュ（希望すれば STEP）になります。ただの JSON なので、アプリは自分の欄 `app.<appId>` に保存でき、ハッシュでキャッシュできます。型と作り方: `src/recipe.ts`（`RecipeBuilder`）。
- **計算する所**: デスクトップ版は、Open CASCADE Technology（OCCT、ソリッドの CAD カーネル）で作った補助プログラム `nodebase-cad-helper` をアプリに同梱し、main プロセスが動かします（`src/node.ts` の `cadMain()` を、アプリの main 側ファイルの `ioHandlers`・`startMain` に足す）。ページは `pickEngine()` で、シェルの `nodebaseIO` 経由で頼みます。ブラウザ版は補助プログラムが無いので、作り済みのメッシュを見せるだけ（`cacheEngine`、`canEvaluate: false`）。
- **丸め（`filletNear`）**: OCCT の丸めは止まることがあるので、子プロセスで時間を区切って行い、形が壊れていない・ソリッドが 1 つ・体積の変化が `volumeTol`（既定 3%）未満のときだけ採用します。まとめて丸められなければ 1 本ずつ試し、結果を `log`（`5@0.8` = 5 本を 0.8 mm で、`3/4` = 4 本中 3 本）に残します。
- **three.js は使いません**。メッシュは `positions`（Float32Array）と `indices`（Uint32Array）。描くのは stage3d です。`deviation(a, b)` は面どうしのずれ（mm）を出します。
- **読み込み**: 重いので、アプリは `await import("@nodebase/cad")` で読み、読み込み中の表示を出してください。wasm は使わないので、Electron の CSP は変わりません（補助プログラムは main プロセスから起動）。
- **補助プログラムの組み方**: `native/`（C++17、OCCT 7.6 以降）。Mac は `brew install opencascade`、Ubuntu は `libocct-*-dev`。CI の `cad-helper-mac` が arm64 版を dylib つきで組み、成果物 `nodebase-cad-helper-macos-arm64` にします。アプリは `<アプリ>/Contents/Resources/cad/` に置きます（`NODEBASE_CAD_HELPER` で場所を変えられる）。
- **ライセンス**: このパッケージは MIT OR Apache-2.0。OCCT は LGPL-2.1（例外付き）で、同梱するときは動的ライブラリのまま入れ、OCCT のライセンス文を添えます。

## English
A base package that gives apps simple solid CAD (booleans and fillets). It knows only geometry, never what a part is for.

- **Recipe (`nodebase.cad/1`)**: a list of named nodes, each one operation (loft through closed splines, sphere, cylinder, half-space, union / cut / intersect, rounding the edges near a point, repair). Each node in `outputs` becomes a mesh (and a STEP file on request). It is plain JSON: apps store it in their own `app.<appId>` field and cache it by hash. Types and builder: `src/recipe.ts` (`RecipeBuilder`).
- **Who computes**: the desktop app bundles `nodebase-cad-helper`, a program built on Open CASCADE Technology (OCCT, a solid-modelling kernel), run by the main process (add `cadMain()` from `src/node.ts` to the app's main-side `ioHandlers` / `startMain`). Pages call `pickEngine()`, which goes through the shell's `nodebaseIO` bridge. The browser version has no helper and only shows meshes made earlier (`cacheEngine`, `canEvaluate: false`).
- **Fillets (`filletNear`)**: OCCT can hang, so each fillet runs in a child process with a time limit and is kept only if the result is valid, one solid, and its volume changed by less than `volumeTol` (3 % by default). If rounding all edges at once fails, edges are tried one by one; the outcome is logged (`5@0.8` = 5 edges at 0.8 mm, `3/4` = 3 of 4).
- **No three.js**: meshes are `positions` (Float32Array) and `indices` (Uint32Array); stage3d draws them. `deviation(a, b)` gives surface-to-surface distances (mm).
- **Loading**: it is heavy; apps load it with `await import("@nodebase/cad")` and show a loading state. No wasm, so the Electron CSP does not change (the helper is started by the main process).
- **Building the helper**: `native/` (C++17, OCCT 7.6+). macOS: `brew install opencascade`; Ubuntu: `libocct-*-dev`. CI job `cad-helper-mac` builds the arm64 helper with its dylibs as the artifact `nodebase-cad-helper-macos-arm64`; apps put it in `<App>/Contents/Resources/cad/` (`NODEBASE_CAD_HELPER` overrides the location).
- **Licences**: this package is MIT OR Apache-2.0. OCCT is LGPL-2.1 (with an exception); bundle it as dynamic libraries and include OCCT's licence text.
