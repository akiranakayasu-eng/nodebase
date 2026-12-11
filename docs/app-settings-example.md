# アプリ固有設定の保存例 / Example: app-specific settings next to the graph

[日本語](#日本語) | [English](#english)

## 日本語
グラフは基盤の形式。アプリ固有の設定は最上位の別の欄 `app.<appId>` に置く（仕様: `docs/integration-spec-v0.md` の 3）。基盤は `app` を解釈せず、知らない appId も含めて往復して保つ。アプリは自分の欄に `version` を持ち、自分で移行する。

```json
{
  "schemaVersion": 1,
  "plugins": [{ "id": "example.plugin", "version": "1.2.0" }],
  "nodes": [{ "id": "n1", "type": "example.node", "params": { "gain": 0.5 } }],
  "edges": [],
  "app": {
    "example-app": {
      "version": 3,
      "outputDevice": "main",
      "recentFiles": ["a.json"]
    },
    "another-app": { "version": 1 }
  }
}
```

アプリ側の読み込みの形（基盤の `loadGraph` のあとに自分の欄だけを取り出して移行する）:

```ts
const g = loadGraph(text);                       // 基盤: app は触らず保つ
const mine = migrateMine(g.app?.["example-app"]); // アプリ: 自分の version で移行
// 保存: g.app = { ...g.app, "example-app": mine }  // 他アプリの欄を消さない
```

守ること: ノード固有のデータは `params`（プラグインの型が持つ）、アプリ全体の設定は `app.<appId>`。基盤の保存形式を変える提案は基盤に出し、アプリ内で形式を分岐させない。

## English
The graph uses the base's format. App-specific settings go in a separate top-level field `app.<appId>` (spec: `docs/integration-spec-v0.md` §3). The base never interprets `app` and round-trips it, including unknown appIds. The app keeps a `version` in its own entry and migrates it itself.

See the JSON above. App-side loading: call the base `loadGraph`, then read and migrate only your own entry using your own `version`; on save, merge into `g.app` without removing other apps' entries.

Rules: per-node data lives in `params` (owned by the plugin's node type); app-wide settings live in `app.<appId>`. Propose format changes to the base; never fork the format inside an app.
