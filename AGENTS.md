# AGENTS.md (nodebase)

[日本語](#日本語) | [English](#english)

## 日本語
- 日本語・英語どちらでも可。公開向け文書は和英併記。
- 触ってよいのは Issue に書かれたファイルだけ。他のディレクトリは変更しない。
- コマンド: `npm install`、`npm test`、`npm run typecheck`、`tools/check-base-neutral.sh`、`tools/check-tokens.sh`（見た目の直書きを増やさない）。
- 合格条件は Issue に書かれたテストが通ること。
- **push の前に `npm run check` を通す**（境界・色トークン・vitest・型チェックを数十秒で一括確認。CI の最初の段と同じ）。`git config core.hooksPath .githooks` で push 時に自動で走る。
- **画面の文言・配置・挙動を変えたら、同じコミットで `apps/shell/scripts/*.mjs` の試験も直す**。試験は表示文字ではなく `data-testid` で部品を探す（文言を確かめる試験は除く）。
- 依存を足したり版を変えたりしたら `package-lock.json` も同じコミットに入れる（CI は `npm ci` で、ずれると赤になる）。

### 絶対ルール: 基盤とアプリの境界（2026-12-11 Akira さん決定、例外なし）
nodebase と ui-core は、今後つくる各アプリに**パッケージとして組み込む**基盤。
1. アプリごとの違いは**プラグイン**（ノード、パラメータ欄、画面部品）で足す。基盤（core / ui-model / ui / std）に**アプリ名・アプリ固有の処理を入れない**。`tools/check-base-neutral.sh`（CI）が禁止語と、基盤からアプリ側パッケージへの import を検査する。
2. 開発途中に基盤を改良したくなったら、**基盤パッケージ自体を直す**。版番号を上げ、アプリは版を固定して取り込む。互換が切れる変更は保存形式の移行（`schemaVersion` と `migrate`）つき。アプリの中に基盤の複製や上書き修正を作らない。
3. アプリ固有のパラメータ設定は**アプリ側で別に保持**する。グラフは基盤の形式、アプリ設定は別の欄 `app.<appId>`。基盤は中身を知らなくても保存・読み込みする。例: `docs/app-settings-example.md`。
4. 試験: 見た目・操作の試験は基盤側、プラグインの試験はアプリ側。
5. 検査を回避するための言い換え・難読化・検査や禁止語の削除はしない。`tools/base-neutral-known.txt` は既知の負債の一覧で、減らすだけ。増やさない。
- 作業前にこの節を読み返し、他のスレッドや Codex に指示するときはこの節を引用する。
- 仕様: `docs/integration-spec-v0.md`。

- パッケージの区分（2026-12-14 宣言）: 基盤 = core / ui-model / ui / std / app-kit（`tools/check-base-neutral.sh` が禁止語とアプリ側への import を検査）。アプリ側（照明・アクチュエータ領域）= `actuator`・`lighting`・`gdtf`・`output`・`patch` と `apps/*-app`。sACN・DMX・GDTF などの語を含んでよく、禁止語の検査の**対象外**だが、基盤から import してはならない（検査する）。`analysis` と `testlab` は汎用の部品で、アプリ名を入れない。

### UI の欄とボタンの規則（2026-12-14 Akira さん決定）
- パラメータ欄は「左にラベル、同じ行の右に操作」、ラベルは短く、ラベル列の幅をそろえる。ボタンは一目でボタンと分かる見た目（地が周囲より明るい・枠・ホバー・押下・無効は薄く・主操作は強調色）。詳細と試験: `docs/ui-layout-rules.md`（LAB1・BTN1・BTN2）。
- **方針 REG1（2026-12-15 Akira さん承認）: 全部入りで登録し、既定は少数**。アプリは機能（ボタン・部品）を登録するだけ。既定の配置は少数の「よく使うもの」、残りはライブラリから使う人が足す（一時的、Reset で戻る）。登録は群・名前（日英）・アイコン・説明（日英）が必須で、検索できる。登録された部品には基盤が自動試験（位置 STAB1、保存・読み込み）をかける。仕様: ui-core の `docs/spec/registry.md`。アプリのスレッドへの指示でこの項を引用すること。
- **絶対（2026-12-15 Akira さん）: ボタンを押しても UI の場所は動かない（STAB1）**。変わる数字は等幅数字＋最小幅、状態で文字が変わるボタン・選択式は最も広い候補の幅に固定（`Fixed`）、使えない部品は消さず無効にして場所を空ける、長い文字は専用の行で「…」、段の折り返しはパネル幅だけで決める。試験は criteria.mjs の STAB1。
- 操作部品は 3 種を見た目で分ける（BTN2）: ボタン（浮いた見た目、1 回動作）／切り替え（入で強調色の塗り＋ランプ）／選択式（3 種以上。▾つき。**クリックで一覧を開いて選ぶ。クリックで値は変わらない**）。部品は `packages/ui/src/Controls.tsx`（ActionButton・ToggleButton・ChoiceButton）。素の `<button>` を新しく作らず、これを使う。

## English
- Japanese or English is fine. Public-facing docs are bilingual.
- Touch only the files named in the Issue; change no other directory.
- Commands: `npm install`, `npm test`, `npm run typecheck`, `tools/check-base-neutral.sh`, `tools/check-tokens.sh` (no new hard-coded look values).
- Acceptance: the tests named in the Issue pass.
- **Run `npm run check` before every push** (base boundary, colour tokens, vitest and typecheck in one go, the same as the first CI steps). `git config core.hooksPath .githooks` runs it automatically on push.
- **When you change UI wording, layout or behaviour, fix the tests in `apps/shell/scripts/*.mjs` in the same commit.** Tests find parts by `data-testid`, not by visible text (except tests that check the wording itself).
- When you add or bump a dependency, commit `package-lock.json` in the same commit (CI uses `npm ci` and fails on drift).

### Hard rule: base vs. apps (Akira, 2026-12-11, no exceptions)
nodebase and ui-core are bases that every future app **embeds as a package**.
1. App differences are added through **plugins** (nodes, parameter fields, UI parts). The base (core / ui-model / ui / std) never contains an **app name or app-specific logic**. `tools/check-base-neutral.sh` (CI) checks forbidden words and imports from the base into app packages.
2. When the base needs improving mid-project, **fix the base package itself**: bump the version; apps pin a version. Breaking changes ship a migration (`schemaVersion` + `migrate`). Never copy or patch the base inside an app.
3. App-specific parameter settings are **kept by the app, separately**: the graph uses the base format, app settings go in a separate field `app.<appId>`; the base saves/loads it without understanding it. Example: `docs/app-settings-example.md`.
4. Tests: look-and-feel and interaction tests live in the base; plugin tests live in the app.
5. Never evade the check by renaming, obfuscating, or deleting the check or words. `tools/base-neutral-known.txt` lists known debts and may only shrink.
- Re-read this section before working, and quote it when instructing other threads or Codex.
- Spec: `docs/integration-spec-v0.md`.
6. **Package classes (declared 2026-12-14)**: *base* = core / ui-model / ui / std / app-kit (checked by `tools/check-base-neutral.sh`: no app words, no imports of app packages). *App-side (lighting / actuator domain) packages* = `actuator`, `lighting`, `gdtf`, `output`, `patch` and `apps/*-app`: they may contain domain words such as sACN, DMX, GDTF and are deliberately **outside the word check**, but the base must never import them (checked). `analysis` and `testlab` are generic helpers: no app words (`analysis` has none; `testlab` is listed in the known-debts file and may only shrink).

### UI field and button rules (Akira, 2026-12-14)
- A parameter field is "label left, control on the right of the same row"; labels short; label column aligned. Buttons must look like buttons (lighter fill than the surroundings, border, hover, pressed, faded when disabled, accent for the main action). Details and tests: `docs/ui-layout-rules.md` (LAB1, BTN1, BTN2).
- **Policy REG1 (Akira, 2026-12-15, approved): register everything, show a few by default.** An app only registers its features (buttons, parts); the default layout holds a few "most used" parts and the rest come from the library, added by the user (temporary; Reset restores). A registration needs group, name (ja/en), icon and description (ja/en) and is searchable; the base auto-tests every registered part (position STAB1, save/load). Spec: `docs/spec/registry.md` in ui-core. Quote this item when instructing app threads.
- **Hard rule (Akira, 2026-12-15): pressing a button never moves the UI (STAB1).** Changing numbers: tabular numerals + min-width; buttons whose text changes with state and choice controls are sized to the widest option (`Fixed`); unavailable controls are disabled, not removed; long text gets its own row with an ellipsis; row wrapping depends on panel width only. Test: STAB1 in criteria.mjs.
- Controls come in three looks that must be told apart (BTN2): button (raised, acts once) / toggle (accent fill + lit dot when on) / choice (three or more; ▾ tab; a click opens the list and never changes the value; Enter/↓ also open it). Components: `packages/ui/src/Controls.tsx` (ActionButton, ToggleButton, ChoiceButton). Do not write new bare `<button>`s; use these.

## Pro・実機での確認は画面を出さない / Do not steal the foreground (2026-12-11 Akira)
- 日本語: 起動・動作確認は CI の実 Chromium（ヘッドレス）と、窓を出さない起動（Electron の `show:false`／オフスクリーン、または仮想ディスプレイ）で行う。Pro の前面には出さない。入れ替え直後の自動確認も窓なしでできる範囲で済ませる。前面に出すのは、Akira さんが目で見る必要がある確認の直前だけで、出す前に 1 行で伝える。理由: 確認のたびに前面に出ると Akira さんの作業の邪魔になる。
- English: Run launch and behaviour checks headless (CI's real Chromium; Electron with `show:false`/offscreen, or a virtual display). Never bring the app to the foreground on the Pro for routine checks, including right after a swap. Bring it forward only just before a check that needs Akira's eyes, and say so in one line first. Reason: popping windows up disturbs Akira's work.
