# 共通アシスタント（Claude とのチャット）/ Shared assistant (chat with Claude)

[日本語](#日本語) | [English](#english)

## 日本語
**目的**: アプリの機能を、Claude とのチャットで操作する。アプリは「道具」を登録するだけ（基盤にアプリ名なし、絶対ルール項 8）。

**部品**
- `@nodebase/assistant`（画面なし）: `createToolRegistry`（道具の登録表）、`createSession`（指示の実行）、`createAnthropicTransport`（Claude API 呼び出し。ホストの信頼できるプロセス＝Electron の main で動かす）、`redact`、会話ファイルの保存・読み込み。
- `@nodebase/ui`: `assistantPanel(opts)`（共通パネル。各 1 つ、位置不動、日英）。`reactPanel` で登録する。
- `@nodebase/core`: `history.batchAsync(label, fn)`（1 回の指示＝1 回の取り消し）。

**道具**: `registry.register({ id, ja, en, description, schema(JSON Schema), risk, run(args, ctx) })`。`risk`: `read`（見るだけ）／`edit`（文書を変える。取り消せる）／`device`（実機に影響。**毎回、人の確認**）。`run` は `{ ok:true, result }` か `{ ok:false, reason }` を返し、理由も含めて Claude に返す。**登録していない道具は Claude に見えず、呼べない**（未登録名・不正な引数は拒否して理由を返す）。

**安全**: (1) API キーは `KeyStore`（OS のキーチェーン。ホストが実装）に保管し、画面・ログ・保存ファイル・グラフ・会話履歴に出さない（入力欄は伏せ字、エラー文は `redact`）。キーを読むのは transport だけ。(2) `device` はパネルの確認ダイアログで「実行する」を押すまで走らない。確認ダイアログを出せない環境では常に拒否。dry-run の設定はセッションが変えず、`ctx.dryRun` として道具に渡す（道具は dry-run 中に実機へ送らない）。(3) 1 回の指示あたりの道具呼び出し数（既定 25）・往復数（既定 12）に上限。(4) `edit` は既定で「適用待ち」: 変更はいったん反映され、`Apply` で確定、`Reject` で 1 回の取り消しで戻る。`mode: () => "auto"` で自動適用に切替。(5) 会話履歴は別ファイル（`serializeConversation`）で、グラフに入れない。

**アプリ（取り込み側）がやること**: 道具を登録する／`assistantPanel({ registry, transport, batch: (l,f)=>history.batchAsync(l,f), undo: ()=>history.undo(), getDryRun, keyStore, available })` を `registerPanel`／Electron の main で `createAnthropicTransport({ getKey })` を動かし、IPC でパネルに橋渡し（Web 版は `available: () => false`）。**アプリが道具にしないもの（実機の出力、E-STOP 解除、dry-run 解除など）は、そもそも登録しない。**

**試験**: 基盤 `criteria.mjs` の ASSIST（デモ `#assistant-demo`）、`packages/assistant/tests`。

### 追記 2026-12-21（ui 0.87 / assistant 0.2）: 1 行で入れる口 `installAssistant`
- アプリは `installAssistant({ graph, history, registry, getDryRun, tools?, describe?, help? })` を呼び、返る `panel` を登録するだけ。基盤が標準のグラフの道具（`graph.list/get/setParam/addNode/connect/disconnect/remove`）、`app.describe`（状態の要約、8 KB まで、秘密らしい名前は伏せる）、1 日のトークン上限（既定 20 万、`dailyTokens`）、1 指示＝取り消し 1 回、実機の確認を付ける。
- 秘密らしい名前（key・token・password・ssid・wifi・auth など）の値は Claude に渡らず、Claude は変えられない（`SECRET_NAME`）。
- デスクトップシェル: API キーは main で OS キーチェーン（safeStorage）に保管し、ページは読めない。通信も main（`nodebaseAssistant` ブリッジ）。キーチェーンが使えないときはキーを保存しない。Web 版は「使えません」。
- `standardTools: false` で標準の道具を外せる。実機に効く道具は `risk: "device"` にする（毎回確認、Dry run は Claude が切れない）。

### アプリ側の追加手順（コピーして使える形）/ 2026-12-21
**前提**: nodebase を ui 0.87.0 以上（コミット 9bdbcc1 以降）に固定する（規則 8: アプリの中に基盤の複製を作らない）。

**1. パネルを足す（アプリのプラグイン登録の場所に 1 か所）**
```ts
import { installAssistant } from "@nodebase/ui";            // 実際の import は他の基盤部品と同じ書き方に合わせる
const { panel } = installAssistant({
  graph: () => graph,                       // 今開いているグラフ
  history: () => history,                   // そのグラフの createHistory（取り消し 1 本）
  registry,                                 // ノードの種類の登録表
  getDryRun: () => app.dryRun,              // アプリの Dry run（Claude は切れない）
  help: { en: "This app …（アプリが何か、道具の名前の意味を英語で数行）" },
  describe: () => ({ mode: app.mode, selected: app.selectedId, playing: app.playing }),  // 状態の要約（JSON、8 KB まで）
  tools: [ /* 2. */ ],
});
registry.registerPanel(panel);              // パネルは 1 アプリに 1 つ。右のタブ列か Tools に出る
```
**1 の別の形（アプリの config から渡す。nagi など、起動時に履歴へ届かないアプリ向け・おすすめ）**: config.ts から `assistant` を export する。App が `installAssistant` を呼び、生きているグラフ・履歴・登録表を渡してパネルを登録する（アプリは `graph`・`history`・`registry` を扱わない）。
```ts
export const assistant = (ctx: { graph(): Graph; history(): History; registry: Registry }) => ({
  help: { en: "This app …" },
  describe: () => ({ mode: …, armed: …, estop: … }),
  tools: [ /* 2. と同じ形。ctx.history() で書類を変える */ ],
  getDryRun: () => …,   // 省略すると常に Dry run 扱い
});
```
基盤シェルは config の `assistant` を `<App assistant={…}>` に渡す（`App` を自前で組むアプリは `assistant` プロップに渡す）。

**2. アプリ固有の道具（任意）**
```ts
{ id: "bubble.setPattern", ja: "パターンを選ぶ", en: "Choose a pattern",
  description: "Choose the bubble pattern by name.",           // Claude に見える説明（英語）
  schema: { type: "object", properties: { name: { type: "string", maxLength: 60 } }, required: ["name"] },
  risk: "edit",                                                // "read" 見るだけ / "edit" 書類を変える（取り消せる）/ "device" 実機に影響（毎回確認）
  run: (a, ctx) => ok ? { ok: true, result: "…" } : { ok: false, reason: "…理由…" } }
```
- 書類を変えるときは必ず `history()` 経由（1 指示＝取り消し 1 回になる）。アプリ独自の状態は `history.batch` か、取り消せる形で。
- `device` の道具は `ctx.dryRun` が true の間は何も送らない。**実機に出す操作・Dry run の切替・E-STOP の解除・接続の切断/接続は道具にしない**。
- 秘密（鍵・パスワード・Wi-Fi・宛先）は戻り値に入れない。名前に key / token / password / ssid / wifi / auth を含む項目は基盤が自動で伏せるが、値そのものを別の名前で返さないこと。
- 標準の道具（graph.list/get/setParam/addNode/connect/disconnect/remove）を使わせたくないアプリは `standardTools: false`。

**3. Electron（鍵と通信）**
- 基盤シェル（apps/shell）で動かすアプリは**何もしなくてよい**（main と preload に入っている）。
- アプリが自前の main / preload を持つ場合: apps/shell/src/main.ts の「LLM assistant」ブロック（`nb:assist-has / set / clear / send`）と、preload.ts の `nodebaseAssistant` をそのまま取り込む。鍵は OS キーチェーン（safeStorage）。ページには鍵を渡さない。

**4. 試験**
- アプリ側: 自分の道具の入力（schema の範囲・不正な値）と戻り値、`describe()` が秘密を含まないこと、`device` の道具が Dry run 中に送らないこと。
- 基盤側の見本: `apps/shell/scripts/criteria.mjs` の ASSISTINST（デモ `#assistant-install-demo`）。偽のブリッジ（`window.nodebaseAssistant`）で、実際の通信なしにパネルを試せる。
- 実際の Claude との会話は API キーが要る（試験版でキーを入れて確かめる。1 日 20 万トークンの上限つき）。
- 試験版は `~/Downloads/test_apps/<アプリ名>/` に最新版だけ。

**5. 済んだと言える条件**: パネルが出る／キー無しで「使えません」または入力不可／キーを入れて「ノードの一覧を見せて」が動く／値の変更が ⌘Z で 1 回で戻る／`device` の道具は確認が出てやめれば送られない／台帳に版を書いた。

## English
**Purpose**: operate an app's features by chatting with Claude. The app only registers *tools*; the base contains no app names (hard rule, item 8).

**Parts**
- `@nodebase/assistant` (no UI): `createToolRegistry`, `createSession`, `createAnthropicTransport` (calls the Claude API; run it in the host's trusted process, i.e. the Electron main process), `redact`, conversation save/load.
- `@nodebase/ui`: `assistantPanel(opts)` (the shared panel; one instance, nothing moves, ja/en), registered through `reactPanel`.
- `@nodebase/core`: `history.batchAsync(label, fn)` (one instruction = one undo step).

**Tools**: `registry.register({ id, ja, en, description, schema (JSON Schema), risk, run(args, ctx) })`. `risk`: `read` (look only) / `edit` (changes the document; undoable) / `device` (affects real equipment; **a person confirms every call**). `run` returns `{ ok:true, result }` or `{ ok:false, reason }`, and the reason goes back to Claude. **A tool that is not registered is invisible to Claude and cannot be called** (an unknown name or bad arguments are refused with the reason).

**Safety**: (1) The API key lives in a `KeyStore` (the OS keychain, implemented by the host) and never appears on screen, in logs, saved files, the graph or the conversation (the field is masked, error texts go through `redact`); only the transport reads it. (2) A `device` tool does not run until "Run it" is pressed in the panel's confirmation dialog; where no dialog can be shown it is always refused. The session never changes the dry-run switch and passes it to the tool as `ctx.dryRun` (a tool must not send to real equipment while it is on). (3) Limits per instruction: tool calls (default 25) and turns (default 12). (4) `edit` is "waiting" by default: the change is applied tentatively, `Apply` keeps it, `Reject` undoes it in one step; `mode: () => "auto"` keeps it at once. (5) The conversation is a separate file (`serializeConversation`), never in the graph.

**What the app does**: register its tools; register `assistantPanel({ registry, transport, batch: (l,f)=>history.batchAsync(l,f), undo: ()=>history.undo(), getDryRun, keyStore, available })`; run `createAnthropicTransport({ getKey })` in Electron's main process and bridge it by IPC (web build: `available: () => false`). **What the app does not want Claude to do (real output, releasing E-STOP, turning dry-run off …) is simply not registered.**

**Tests**: ASSIST in the base `criteria.mjs` (demo `#assistant-demo`), `packages/assistant/tests`.

### Addendum 2026-12-21 (ui 0.87 / assistant 0.2): the one-call entry `installAssistant`
- An app calls `installAssistant({ graph, history, registry, getDryRun, tools?, describe?, help? })` and registers the returned `panel`. The base adds the standard graph tools (`graph.list/get/setParam/addNode/connect/disconnect/remove`), `app.describe` (a state summary, cut at 8 KB, secret-looking names hidden), a daily token limit (default 200 000, `dailyTokens`), one undo step per instruction and the confirmation for equipment.
- Values under secret-looking names (key, token, password, ssid, wifi, auth …) are never given to Claude and Claude cannot change them (`SECRET_NAME`).
- Desktop shell: the API key is kept in the main process in the OS keychain (safeStorage) and the page cannot read it; the request is made there too (the `nodebaseAssistant` bridge). Without the keychain the key is not stored. The web build shows "not available".
- `standardTools: false` leaves the standard tools out. Tools that affect equipment use `risk: "device"` (confirmed every time; Claude cannot turn Dry run off).

### Adding it to an app (copy and use) / 2026-12-21
**Prerequisite**: pin nodebase at ui 0.87.0 or later (commit 9bdbcc1 or later). Rule 8: never copy the base into the app.

**1. Add the panel (one place, where the app registers its plugins)**
```ts
import { installAssistant } from "@nodebase/ui";            // spell the import like the app's other base imports
const { panel } = installAssistant({
  graph: () => graph,                       // the open graph
  history: () => history,                   // that graph's createHistory (one undo sequence)
  registry,                                 // the node type registry
  getDryRun: () => app.dryRun,              // the app's dry-run switch (Claude cannot turn it off)
  help: { en: "This app … (what the app is, what the tool names mean, a few lines)" },
  describe: () => ({ mode: app.mode, selected: app.selectedId, playing: app.playing }),  // state summary (JSON, up to 8 KB)
  tools: [ /* 2. */ ],
});
registry.registerPanel(panel);              // one per app; it appears in the right tab row or under Tools
```
**Another way for step 1 (from the app's config; recommended for apps such as nagi that cannot reach the history at start-up)**: export `assistant` from config.ts. The App calls `installAssistant` with the live graph, history and registry and registers the panel (the app never handles `graph`, `history` or `registry` itself).
```ts
export const assistant = (ctx: { graph(): Graph; history(): History; registry: Registry }) => ({
  help: { en: "This app …" },
  describe: () => ({ mode: …, armed: …, estop: … }),
  tools: [ /* same shape as step 2; change the document through ctx.history() */ ],
  getDryRun: () => …,   // omitted = always treated as Dry run
});
```
The base shell passes the config's `assistant` to `<App assistant={…}>` (an app that builds `App` itself passes the `assistant` prop).

**2. The app's own tools (optional)**
```ts
{ id: "bubble.setPattern", ja: "パターンを選ぶ", en: "Choose a pattern",
  description: "Choose the bubble pattern by name.",           // what Claude sees (English)
  schema: { type: "object", properties: { name: { type: "string", maxLength: 60 } }, required: ["name"] },
  risk: "edit",                                                // "read" only looks / "edit" changes the document (undoable) / "device" affects equipment (confirmed every time)
  run: (a, ctx) => ok ? { ok: true, result: "…" } : { ok: false, reason: "…why…" } }
```
- Change the document only through `history()` (one instruction = one undo step); keep the app's own state undoable too.
- A `device` tool sends nothing while `ctx.dryRun` is true. **Never make a tool that sends to equipment for real, switches Dry run, releases E-STOP, or connects / disconnects.**
- Never return secrets (keys, passwords, Wi-Fi, addresses). Names containing key / token / password / ssid / wifi / auth are hidden automatically, but do not return the same value under another name.
- An app that must not let Claude edit the graph directly sets `standardTools: false`.

**3. Electron (key and requests)**
- An app that runs on the base shell (apps/shell) needs **nothing** (main and preload already have it).
- An app with its own main / preload copies the "LLM assistant" block of apps/shell/src/main.ts (`nb:assist-has / set / clear / send`) and `nodebaseAssistant` of preload.ts. The key stays in the OS keychain (safeStorage); the page never gets it.

**4. Tests**
- App side: its tools' inputs (schema range, bad values) and results, that `describe()` holds no secrets, that `device` tools send nothing in Dry run.
- Base model: ASSISTINST in `apps/shell/scripts/criteria.mjs` (demo `#assistant-install-demo`), which uses a fake bridge (`window.nodebaseAssistant`) so the panel can be tested with no network.
- A real conversation needs an API key (enter it in the test build; 200 000 tokens per day cap).
- Test builds go to `~/Downloads/test_apps/<app name>/`, latest only.

**5. Done means**: the panel shows / without a key it says "not available" or the input is off / with a key "list the nodes" works / a value change goes back with one ⌘Z / a `device` tool asks and sends nothing if declined / the version is in the ledger.
