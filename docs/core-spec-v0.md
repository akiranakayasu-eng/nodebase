# nodebase コア仕様 v0 / Core Spec v0

[日本語](#日本語) | [English](#english)

## 日本語

### 1. パッケージ構成
- `packages/core`: グラフ形式、ノード定義 API、型、実行エンジン、Undo、保存。DOM・Node に依存しない純粋な TypeScript。
- 入出力アダプタ（OSC、MIDI、シリアル、WebSocket、各アプリの出力方式など）は基盤に含めない。`registerIO` で足す別プラグイン（例 `plugins/io-*`、アプリ側）として作る。基盤は `IODef` の形だけを定める。例: 照明アプリは sACN・Art-Net・DMX を自分の側のプラグインで持つ。
- `packages/ui`: ノードキャンバス、インスペクタ（React）。
- `packages/std`: 標準ノード（計算、波形、ボイド、ノイズ、FFT など）。
- `apps/shell`: Electron の殻。プラグインを読み込んで 1 つのアプリにする。

### 2. 型
`number` / `vec2` / `vec3` / `color` / `bool` / `trigger` / `string` / `curve` / `bundle<T>`（N 個の束）/ `slots`（ユニバースのスロット列）。自動変換表は core の 1 か所（`typeConversions`）。`bundle<number>` は Float32Array で持つ。スカラーは長さ 1 の束として扱え、長さの違う束同士はブロードキャスト（長さ 1 は N に拡張）する。

### 3. グラフの JSON 形式（`schemaVersion: 1`）
```json
{
  "schemaVersion": 1,
  "plugins": [{ "id": "std", "version": "0.1.0" }],
  "nodes": [{ "id": "n1", "type": "std.sine", "pos": [0, 0], "params": { "freq": 1 } }],
  "edges": [{ "from": ["n1", "out"], "to": ["n2", "a"] }],
  "groups": [],
  "assets": []
}
```
並びは id 順に固定し、差分が読みやすい。版が古い場合は `migrate(schemaVersion)` で上げる。未登録のノード型は `missing: true` の欠けノードとして保持し、保存で消さない。

### 4. プラグイン API
```ts
interface Plugin { id: string; version: string; register(host: PluginHost): void }
interface PluginHost {
  registerPortType(def: PortTypeDef): void;
  registerNodeType(def: NodeTypeDef): void;
  registerIO(def: IODef): void;
  registerPanel(def: PanelDef): void;
}
interface NodeTypeDef {
  type: string;                       // "std.sine"
  inputs(params): PortDef[];          // 動的にポートを生やせる
  outputs(params): PortDef[];
  params: ParamDef[];                 // 範囲・単位・既定値
  evaluate(ctx: EvalCtx): void;       // 入力＋状態＋時間 → 出力。副作用なし
}
```
`EvalCtx` は `inputs`、`outputs`、`state`（ノードごとの永続）、`time`（仮想時間可）、`dt`、`rng`（種つき）を持つ。

### 5. 実行エンジン
- トポロジカル順で評価、入力が変わったノードだけ再計算（dirty flag）。
- 固定周期の tick（既定 44 Hz）。時間は外から注入する（実時間／仮想時間）。
- ヘッドレス: `runSteps(n, { seed })`、`reset()`。画面なしで実時間を待たずに回せる。
- Worker／別プロセス上で動かす。画面との通信は変更のメッセージ（パラメータ変更、値の監視）のみ。

### 6. Undo と保存
すべての編集は「コマンド」（do/undo）として履歴に積む。グラフ全体の保存は `.nodebase.json`、プリセットはパラメータ差分。

### 7. 試験
`packages/core` は Vitest。(a) 型の変換、(b) 束のブロードキャスト、(c) 評価順と dirty flag、(d) 同じ種で同じ結果、(e) 保存→読み込みで同じグラフ、(f) 欠けノードの保持、(g) 性能（1 万ノード・束 3000 で tick 時間を出力）。

## English

### 1. Packages
`packages/core` (graph format, node-definition API, types, engine, undo, persistence; pure TypeScript with no DOM/Node dependency), I/O adapters (OSC, MIDI, serial, WebSocket, an app's own output protocols) are not part of the base: they are separate plugins registered via `registerIO` and live on the app side; the base only defines the `IODef` shape (e.g. a lighting app ships its own sACN/Art-Net/DMX plugin). `packages/ui` (React node canvas and inspector), `packages/std` (standard nodes), `apps/shell` (Electron shell that loads plugins).

### 2. Types
`number`, `vec2`, `vec3`, `color`, `bool`, `trigger`, `string`, `curve`, `bundle<T>` (N-channel bundle backed by Float32Array), `slots` (fixed-length integer slot array; apps map it to their protocol). A single conversion table lives in core. Scalars are bundles of length 1; bundles of different lengths broadcast (length 1 expands to N).

### 3. Graph JSON (`schemaVersion: 1`)
See the JSON example above. Keys are in a stable order for readable diffs; old versions are upgraded with `migrate`; unregistered node types are kept as `missing` nodes and never dropped on save.

### 4. Plugin API
A plugin has `id`, `version` and `register(host)`; the host exposes `registerPortType`, `registerNodeType`, `registerIO`, `registerPanel`. A node type declares dynamic input/output ports, parameters (range, unit, default) and a side-effect-free `evaluate(ctx)` where `ctx` provides inputs, outputs, persistent per-node state, (virtual) time, dt and a seeded RNG.

### 5. Engine
Topological evaluation with dirty flags; fixed-rate tick (default 44 Hz) with injected time; headless `runSteps(n, {seed})` and `reset()`; runs in a Worker/separate process, communicating with the UI only via change and probe messages.

### 6. Undo and persistence
All edits are commands (do/undo). Whole graphs are saved as `.nodebase.json`; presets are parameter diffs.

### 7. Tests
Vitest in `packages/core`: type conversion, bundle broadcasting, evaluation order and dirty flags, seeded determinism, save/load round trip, missing-node preservation, and a performance benchmark (10,000 nodes, bundle of 3,000).

## パネル契約 / Panel contract (v0, 2026-12-08)
`registerPanel({ id, title, slot: "side"|"bottom"|"top", mount(container, api) → dispose })`。パネルはエンジンに直接触れず、`PanelApi`（`getGraph` / `getOutput` / `send(EngineMessage)` / `on(HostEvent)`）だけを使う。`EngineMessage`: setParam、setMode（sim/device/both）、stopAll、runJob、cancelJob。`HostEvent`: graphChanged、mode、jobProgress（progress 0〜1、metrics）、jobDone。型は packages/core/src/registry.ts。
A panel never touches the engine directly; it uses only `PanelApi`. Message and event types are in packages/core/src/registry.ts.
