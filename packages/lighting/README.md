# @nodebase/lighting

[日本語](#日本語) | [English](#english)

## 日本語
照明のプラグイン（アプリ側）。GDTF の灯体 1 台を 1 つのノード（`makeFixtureNodeType`）にし、複数の灯体のスロットを 1 つのユニバースにまとめるノード `lighting.universe`、3D ビュー用の計算 `beamState` を持つ。関連パッケージ: `gdtf`（GDTF を読む）、`patch`（灯体の配置と値 → DMX スロット）、`output`（sACN・Art-Net の組み立てと送信、Node 側）。基盤（core / ui-model / ui / std）には入れない。

## English
Lighting plugin (app side). Turns a GDTF fixture mode into a node (`makeFixtureNodeType`), merges fixture slot blocks into a universe (`lighting.universe`), and provides `beamState` for the 3D view. Related packages: `gdtf` (parse GDTF), `patch` (fixture placement and values to DMX slots), `output` (sACN / Art-Net packet building and sending, Node side). Never part of the base (core / ui-model / ui / std).
