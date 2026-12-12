# Changelog

## 未リリース / Unreleased
- 日本語: ライセンスを MIT または Apache-2.0 に決め、LICENSE-MIT・LICENSE-APACHE を追加（package.json に license 欄）。 / English: licensed under MIT or Apache-2.0; added LICENSE-MIT and LICENSE-APACHE (license field in package.json).

## 0.1.0 (2026-12-12)
- 日本語: 初めての版固定。保存形式 `schemaVersion` 2（`app` 欄、移行の枠、キー付きパラメータ `tracks`）。/ English: first pinnable release. File format `schemaVersion` 2 (`app` field, migration chain, keyed parameters `tracks`).
- 移行 / Migration: v0・v1 のファイルは読み込み時に自動で v2 になる / v0 and v1 files are upgraded automatically on load.
