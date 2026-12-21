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
