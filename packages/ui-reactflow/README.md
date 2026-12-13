# @nodebase/ui-reactflow

[日本語](#日本語) | [English](#english)

## 日本語
ノード画面（`NodeCanvas`）の React Flow（MIT）版。`@nodebase/ui` の `NodeCanvas` と同じ props で差し替えられる別パッケージです。基盤の `ui` は React Flow に依存しません。
- 正本は core のまま。React Flow は制御モードで、移動・接続・削除はすべて `history`（複数編集は `history.batch` で Undo 1 手）に通ります。選択はホスト、視点は React Flow が持ちます。
- アプリごとの違いはプラグイン（`RfPlugin`: `nodeColor` / `portColor` / `frames`）で足します。アプリ名・アプリ固有の処理は入れません（絶対ルール）。
- 測定: `apps/rf-bench`（窓なしの Chromium）。試作の結果は `docs` ではなく共有資料「ReactFlow試作の結果v0」を参照。
- 表示: 画面に React Flow の表示が出ます（MIT、公式の無料利用条件に従う）。

## English
A React Flow (MIT) version of the node canvas, drop-in compatible with `NodeCanvas` props, shipped as a separate package. The base `ui` package does not depend on React Flow.
- core stays the source of truth. React Flow is controlled; every move/connect/delete goes through `history` (multi-edits use the base `history.batch`, one undo step). Selection is owned by the host, the viewport by React Flow.
- App differences are added by plugins (`RfPlugin`: `nodeColor` / `portColor` / `frames`). No app names or app-specific logic (hard rule).
- Benchmarks: `apps/rf-bench` (headless Chromium).
- The React Flow attribution is shown on screen (MIT; follows its free-use terms).
