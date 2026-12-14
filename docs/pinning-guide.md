# 版固定と更新の手順 / Pinning and upgrading nodebase

[日本語](#日本語) | [English](#english)

## 日本語
**基盤の版**: 各パッケージは semver（`packages/*/package.json`）。互換が切れる変更は major を上げ、`CHANGELOG.md` に移行手順を書く。保存形式は `schemaVersion`（ファイルは今 3、グラフは 2）で、`packages/core/src/graph.ts` の `MIGRATIONS` が古い版を順に新しくする。

**アプリが取り込む手順**
1. 版を固定する: 完全一致の版（`@nodebase/core@0.2.0`）、または git のタグ／コミット。範囲指定（`^`）は使わない。
2. 更新は、アプリ側が意図して行う: 版を上げる → アプリ自身のプラグイン試験と移行試験を通す → 通ってから取り込む。
3. 基盤に不具合・足りない機能があれば、基盤を直して版を上げ、アプリはそれを取り込む（アプリ側に基盤のコピーを直さない）。
4. アプリ固有設定は `app.<appId>` に置く。基盤は中身を解釈せず保存する。

**保存形式を変えるとき（基盤側）**: `SCHEMA_VERSION` を 1 つ上げる → `MIGRATIONS[旧版]` を足す → `tests/fixtures/graph-v<旧版>.json`（固定の見本）と試験を足す → major を上げて CHANGELOG に書く。

## English
**Versions**: each package follows semver (`packages/*/package.json`); breaking changes bump major with migration notes in `CHANGELOG.md`. The file format is `schemaVersion` (now 3 for project files, 2 for graphs); `MIGRATIONS` in `packages/core/src/graph.ts` upgrades old files step by step.

**How an app adopts it**
1. Pin an exact version (`@nodebase/core@0.2.0`) or a git tag/commit. No ranges (`^`).
2. Upgrade deliberately: bump → pass the app's own plugin and migration tests → only then adopt.
3. A bug or missing feature in the base is fixed in the base (new version), never in a private copy inside the app.
4. App-specific settings live in `app.<appId>`; the base stores them without interpreting them.

**When the file format changes (base side)**: bump `SCHEMA_VERSION` → add `MIGRATIONS[old]` → add a fixed `tests/fixtures/graph-v<old>.json` and a test → bump major and note it in the CHANGELOG.

## 外部の画面部品 / External UI library
- 日本語: ノード画面は React Flow（`@xyflow/react`、MIT）で描く。版は `packages/ui/package.json` で**完全一致の固定**（今 12.8.4）。React Flow の型は `packages/ui/src/RfCanvas.tsx` の外に出さず、公開面は `NodeCanvasProps`（契約）だけ。描画を差し替えるときはこのファイルだけを置き換える（自作 SVG の `NodeCanvas.tsx` を退避用に残してある）。
- English: The node screen is drawn with React Flow (`@xyflow/react`, MIT), pinned to an exact version in `packages/ui/package.json` (now 12.8.4). React Flow's types never leave `packages/ui/src/RfCanvas.tsx`; the public surface is `NodeCanvasProps` only. To swap the renderer, replace that one file (the hand-made SVG `NodeCanvas.tsx` is kept as a fallback).
