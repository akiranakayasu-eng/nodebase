# 基盤パッケージとしての組み込み仕様 v0 / Embedding nodebase as a package (spec v0)

[日本語](#日本語) | [English](#english)

## 日本語

> 2026-12-12 追記（案 A）: nodebase は ui-core の**契約の型だけ**に依存し、ui-core の核を呼ばない。ui-core は nodebase を知らない。両者をつなぐ橋はアプリ側（`apps/*-app/bridge.ts`）。基盤本体が互いを import しない、という境界は変わらない。

方針（2026-12-11 Akira さん）: nodebase 完成後は、基盤をパッケージとして今後のアプリに組み込み、アプリごとの仕様はプラグインで足す。基盤の改良は基盤パッケージ自体を直すのが基本。アプリ固有のパラメータ設定はアプリ側で別に持つ。

### 1. 拡張の入口と、基盤にアプリ名を入れないこと
- 拡張は `Plugin{id,version,register(host)}` の `registerNodeType` / `registerPortType` / `registerIO` / `registerPanel` だけで行う（ノード、パラメータ欄、画面部品）。
- 基盤（core / ui-model / ui / std）のコード・型・文言・試験に、特定アプリの名前や語を入れない。検査: CI で core/ui/std の中身を禁止語（アプリ名の一覧）で grep し、見つかれば失敗にする。
- アプリ固有のノード・パネルは `packages/<app>` か、アプリ側リポジトリに置く（今の `actuator`、`testlab` が見本）。

### 2. 版番号と取り込み
- 基盤の各パッケージは semver。互換が切れる変更は major を上げ、CHANGELOG に移行手順を書く。
- アプリは版を固定して取り込む（`@nodebase/core@x.y.z` の完全一致、または git のタグ／コミット固定）。更新はアプリ側が意図して行い、CI の全試験が通ってから取り込む。
- 保存形式は `schemaVersion`。上げるときは `migrate(from → to)` を core に置き、古いファイルは読み込み時に順に変換する。新しい版のファイルを古い基盤が開いたときは壊さず「新しすぎる」と表示する。移行の試験（古い版の見本ファイル → 現行）を固定の見本つきで置く。

### 3. 保存形式: グラフとアプリ固有設定
- グラフ JSON は基盤の形式。アプリ固有の設定は最上位の別の欄 `app: { "<appId>": <任意の JSON> }` に置く。
- 基盤は `app` の中身を解釈せず、そのまま保存・読み込み・往復して保つ（知らない appId の欄も消さない）。アプリは自分の欄を自分の版管理（`app.<appId>.version`）で扱う。
- ノード単位の固有データは `params` ではなくプラグインの型が持つ。未知のプラグインのノードは `missing` として残し、保存で失わない。

### 4. 試験の分担
- 基盤側: 核の試験、見た目・操作の試験（スモーク、幅×テーマの全数、全ノード種類、回帰表 `docs/regression.md`）。
- アプリ側: 自分のプラグイン（ノードの計算、パネル）の試験と、アプリ固有設定の移行試験。基盤の見た目の試験は繰り返さない。
- 基盤を直すと、取り込んでいる各アプリの CI が基盤の版上げで走る。

### 実装の状況（v0 時点）
- 実装済み: 3 の `app` 欄（往復試験つき）、1 の禁止語検査（tools/check-base-neutral.sh、CI）。未実装: 版固定の手順書と migrate の実例（schemaVersion 2 が要るとき）。

## English

> Added 2026-12-12 (option A): nodebase depends only on ui-core's **contract types** and never calls the ui-core core; ui-core does not know nodebase. The bridge between them is app-side (`apps/*-app/bridge.ts`). The rule that the base packages do not import each other is unchanged.

Policy (2026-12-11, Akira): once nodebase is done, apps embed it as a package and add app-specific behaviour through plugins. Improvements to the base are made in the base package itself. App-specific parameter settings are kept separately by each app.

### 1. Extension points; no app names in the base
- Extend only via `Plugin{id,version,register(host)}` using `registerNodeType` / `registerPortType` / `registerIO` / `registerPanel` (nodes, parameter fields, UI parts).
- The base (core / ui-model / ui / std) must not contain any app's name or vocabulary in code, types, strings or tests. Check: CI greps those packages for a list of forbidden app names and fails on a hit.
- App-specific nodes/panels live in `packages/<app>` or in the app's own repository (`actuator` and `testlab` are examples).

### 2. Versions and adoption
- Each base package follows semver; breaking changes bump major and carry migration notes in the CHANGELOG.
- Apps pin an exact version (exact `@nodebase/core@x.y.z`, or a git tag/commit) and update deliberately, only after their CI passes.
- File format: `schemaVersion`. A bump ships a `migrate(from → to)` in core; old files are converted step by step on load. A file from a newer version is not corrupted: it is refused with a clear "too new" message. Migration tests use fixed sample files per old version.

### 3. File format: graph vs app settings
- The graph JSON is the base's format. App-specific settings go in a separate top-level field `app: { "<appId>": <any JSON> }`.
- The base never interprets `app`; it saves, loads and round-trips it unchanged (unknown appIds included). Each app versions its own entry (`app.<appId>.version`).
- Per-node custom data belongs to the plugin's node type. Nodes of unknown plugins are kept as `missing` and not lost on save.

### 4. Who tests what
- Base: core tests, look-and-feel tests (smoke, theme×size matrix, all node types, `docs/regression.md`).
- App: tests of its own plugins (node maths, panels) and migration of its own settings; it does not repeat the base's visual tests.
- A base release triggers each adopting app's CI when it bumps the pinned version.

### Status (v0)
- Done: `app` field (round-trip test) and forbidden-name check (tools/check-base-neutral.sh, CI). Not yet: pinning guide and a real migrate example (when schemaVersion 2 is needed).

## Multi-select shared parameters / 複数選択の共通パラメータ
- `ParamDef.shared` (plugin-declared key): with 2+ nodes selected, params of the same kind with the same key (`shared`, else the name) become ONE editable row; an edit sets all of them as ONE undo step (`history.batch`), so one undo restores every original value (tested in `packages/ui/tests/multiParams.test.ts`).
- Params only one node has are shown greyed in a separate block ("Select one node to change"); the block's rows never move the editable rows.
- Known risk: a plain param whose name equals a declared `shared` key on another type collides with it. Fix: plugins must not reuse a declared key as a plain name (a CI check can be added later).
- Known limit: same-name params of different meaning merge too (that is the "same name, same kind" rule); declare distinct names or `shared` to separate.
