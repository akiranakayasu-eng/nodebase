# Carrying the auto demo in an app / アプリに自動デモを載せる

[日本語](#日本語) | [English](#english)

## 日本語
基盤（nodebase）は、アプリが **config から `demo` を export するだけ** で、自動デモ（操作バー・字幕・枠・再生）と CI 用の口 `window.__demoCheck` を出します。アプリ名・アプリ固有の処理は基盤に入れません（シナリオ・サンプル・道具はアプリのもの）。

1. アプリの config（`@app` に当たるファイル、`plugins` や `jobIds` を export しているもの）で `demo: AppDemoConfig` を export する。
   - `scenarios`: `[{ id, scenario }]`（形式 `nodebase.demo/1`、章ごとに深さ 1〜3 の手順）。
   - `callTool(id, args, { dryRun: true })`: アプリのアシスタントの道具レジストリを呼ぶ口。デモは常にドライラン。
   - `snapshot()` / `restore(token)`: デモ用サンプルの写しと戻し（利用者の本物のプロジェクトには触れない）。
   - `deviceTools`: 実機に届く道具の id（`risk: "device"`）。デモは呼ばず、呼ぼうとした回数を CI が数える（0 でなければ落ちる）。
   - `catalog`: アプリの全道具 id と全 data-testid（検証と「どのシナリオにも出ない」一覧に使う）。`allowMove`: 末尾に増える一覧など、動いてよい testid。
   - `onOpen` / `onClose`: デモの開始・終了時にサンプルへ切り替え・戻す。
2. シェルが 起動後に `installAppDemo(demo)` を呼ぶ（アプリ側は何もしない）。デモを始めるには URL を `#demo` または `#demo=<シナリオ id>` にする、またはアプリの Help などから `window.__nbDemo.start(id?, { depth, lang })`。操作バーの ✕ / Esc で終わる。
3. CI: `apps/shell/scripts/demo-check.mjs`（全シナリオを深さ 1〜3・英日で再生し、終わる・位置が動かない・device 0 を確かめる）と、リリース時の `demo-record.mjs`（動画と英日字幕）が `window.__demoCheck` を使う。新しい機能・パネルを足す PR は同じ PR でシナリオも直す。
4. 禁止: 実機・本番出力・接続・E-STOP の解除・マイクやカメラの許可に触れること（疑似入力を使う）。

## English
nodebase carries the auto demo (control bar, captions, frame, playback) and the CI hook `window.__demoCheck` once an app **exports `demo` from its config**. No app names or app-specific logic go into the base (scenarios, samples and tools are the app's).

1. In the app's config (the file `@app` points at, the one exporting `plugins` and `jobIds`) export `demo: AppDemoConfig`:
   - `scenarios`: `[{ id, scenario }]` (format `nodebase.demo/1`, steps at depth 1-3 per chapter).
   - `callTool(id, args, { dryRun: true })`: the way into the app's assistant tool registry. A demo is always a dry run.
   - `snapshot()` / `restore(token)`: a copy of the demo sample and the way back (the user's real project is never touched).
   - `deviceTools`: ids of tools that reach real equipment (`risk: "device"`). The demo never calls them; CI counts attempts (must be 0).
   - `catalog`: every tool id and every data-testid of the app (used for validation and the "not in any scenario" list). `allowMove`: testids that may legitimately move (a list that grows at its end).
   - `onOpen` / `onClose`: switch to the sample when a demo starts and back when it ends.
2. The shell calls `installAppDemo(demo)` after start-up (the app does nothing). Start a demo with the URL `#demo` or `#demo=<scenario id>`, or from the app's Help menu with `window.__nbDemo.start(id?, { depth, lang })`. ✕ / Esc ends it.
3. CI: `apps/shell/scripts/demo-check.mjs` (plays every scenario at depth 1-3 in en/ja; must end, move nothing, cause zero device calls) and, at release time, `demo-record.mjs` (videos with en/ja captions) use `window.__demoCheck`. A PR that adds a feature or panel updates the scenario in the same PR.
4. Never: touch real devices, live output, connecting, releasing E-STOP, or mic/camera permission (use synthetic inputs).
