# Changelog

## ui / analysis 0.21.0 (2026-12-18) — additive
- 日本語: **深度・骨格の入力（Body input）の共通部品**。`parseBodyFrame`（人の有無・中心・速さ・前景・32 関節の bodies を読む。形がゆるくても落ちない）、`BODY_JOINTS`、`jointOf`、`BodyTracker`（速さの補完）。`@nodebase/ui` に `connectBody(ws://…)` / `playBodyRecording(jsonl)`、ノード `sense.body.presence / center / joint / hands`、パネル `bodyPanel()`、プラグイン `bodyPlugin`。センサーが無い Mac は録画（1 行 1 コマの JSON）の再生で試験できる。**仮定**: 橋渡しの JSON の細かい項目名は README で未確認のため、読み取りは `centroid|center`、`velocity|speed`、`foreground`、`bodies[].joints[]`（{x,y,z,conf} または [x,y,z,conf]）を受け付ける。違えば `body.ts` の読み取り部だけ直す（基準 BODY）。
- English: **Shared depth / skeleton input (Body input)**. `parseBodyFrame` (presence, centre, speed, foreground and 32-joint bodies; tolerant of shape), `BODY_JOINTS`, `jointOf`, `BodyTracker` (derives speed). In `@nodebase/ui`: `connectBody(ws://…)` / `playBodyRecording(jsonl)`, nodes `sense.body.presence / center / joint / hands`, panel `bodyPanel()`, plugin `bodyPlugin`. Without the sensor, play a recording (one JSON frame per line). **Assumption**: the exact field names of the bridge JSON are not yet checked against its README; the reader accepts `centroid|center`, `velocity|speed`, `foreground`, `bodies[].joints[]` ({x,y,z,conf} or [x,y,z,conf]). If they differ, only the reader in `body.ts` changes (criterion BODY).
- 移行 / Migration: 不要（加算） / none (additive).

## output 0.2.0 / timeline-core 0.20.0 (2026-12-18) — breaking (small)
- 日本語: (1) **packages/output がブラウザ向けビルド（Electron の renderer）から取り込めるようにした**。`sender.ts` から `node:dgram`・`node:crypto` をなくし、`createSender` は `socket` を必ず受け取る（無いと説明つきで例外）。実際の UDP は新しい `@nodebase/output/src/node`（`createNodeSender` / `createNodeSocket`、main 側だけで使う）に分けた。`createSacnTarget({ sender })` に renderer から main へ転送する送り手を差し込める。(2) **キューからタイムラインを呼ぶ**: `CueItem.call`（構成の id）と `linkCueListToTimeline`。(3) **マーカーで Go**: `goOnMarkers(list, events, "Go")`（名前が Go で始まるマーカーに着いたらキューリストが Go）。
- English: (1) **packages/output can be imported from a browser build (an Electron renderer)**. `sender.ts` no longer imports `node:dgram` / `node:crypto`; `createSender` requires a `socket` (clear error otherwise). The real UDP lives in the new `@nodebase/output/src/node` (`createNodeSender` / `createNodeSocket`, main process only). `createSacnTarget({ sender })` takes a sender that forwards from the renderer to main. (2) **Cue calls timeline**: `CueItem.call` (a composition id) and `linkCueListToTimeline`. (3) **Marker → Go**: `goOnMarkers(list, events, "Go")`.
- 移行 / Migration: Node で `createSender()` を引数なしで呼んでいたら `createNodeSender()`（`.../output/src/node`）に替える（lighting-app は替え済み）。`createSacnTarget()` は Node では `sender: createNodeSender()` を渡す。 / In Node, replace argument-less `createSender()` with `createNodeSender()`; pass `sender: createNodeSender()` to `createSacnTarget()`.

## ui 0.19.0 (2026-12-18) — additive
- 日本語: **Workspace のモード別アクセント色** `WorkspaceDef.accent`。指定したモードでは、切替の選択中の塗り・タブの下線・窓の上端の細い線（固定・重ねて表示）がその色になる。指定の無いモードは今までの色で線も出ない。位置は動かない（基準 WSACCENT）。
- English: **Per-mode accent colour for Workspaces** `WorkspaceDef.accent`. In a mode that sets it, the selected segment of the switch, tab underlines and a thin line at the window top (fixed overlay) use that colour. Modes without it keep the normal colour and draw no line. Nothing moves (criterion WSACCENT).
- 移行 / Migration: 不要（加算） / none (additive).

## ui / analysis 0.18.0 (2026-12-18) — additive
- 日本語: **ライブ入力（音・カメラ）の共通部品**（Bubble Display の音楽リアクティブ・カメラインタラクティブの土台）。(1) analysis: `bandsFromSpectrum`（対数 8 帯域）、`BeatDetector`（低域のエネルギーから拍と BPM）、`motionBetween`（フレーム差の動き量・重心・4×4 格子）。単体試験つき。(2) ui `senseInputs`: マイクとカメラを入れる／切る・機器の選択・感度の保存（localStorage、音も映像も保存・送信しない）、ノード `sense.audio.level` / `sense.audio.bands` / `sense.audio.beat` / `sense.camera.motion` を足す `sensePlugin`。(3) ui `sensePanel`: 入力パネル（入／切、機器、音量・8 帯域・拍と BPM のメーター、動きのメーターとプレビュー、感度）。許可されないときは文言を出す。メーター・プレビュー・文言の行は固定サイズで、値が動いても位置は動かない。基準 SENSE（偽のマイクとカメラで画面試験）。割り当て（何を何に使うか）はアプリのプラグイン。Kinect などの深度・骨格は別の版（Windows 側の橋渡しの方式を決めてから）。
- English: **Shared live-input parts (microphone and camera)**, the base for music-reactive and camera-interactive features. (1) analysis: `bandsFromSpectrum` (8 log bands), `BeatDetector` (beats and BPM from the low-band energy), `motionBetween` (frame-difference amount, centre, 4×4 grid), with unit tests. (2) ui `senseInputs`: switch the microphone and camera on and off, choose the device, keep the sensitivity (localStorage; no sound or picture is stored or sent), and `sensePlugin` adding the nodes `sense.audio.level`, `sense.audio.bands`, `sense.audio.beat`, `sense.camera.motion`. (3) ui `sensePanel`: the Inputs panel (on/off, device, level, 8 bands, beat and BPM meters, motion meter and preview, sensitivity), with a message when permission is refused. Meters, preview and the message row have fixed sizes, so nothing moves when values change. Criterion SENSE (screen test with fake microphone and camera). What the values drive is the app's plugin. Depth and skeleton input (Kinect etc.) comes in a later version (after the Windows-side bridge is decided).
- 移行 / Migration: 不要（加算のみ） / none (additive only).

## ui 0.17.0 (2026-12-18) — additive
- 日本語: (1) **色指定の共通部品** `ColorPicker`（埋め込み用）と `colorPanel`（パネル）: 色相・彩度のホイール（ドラッグ・矢印キー）＋明るさ、R G B のスライダーと数値、16 進欄と見本、カスタムパレット（今の色を保存 / 押して適用 / 選んで削除、最大 12 色、既定は localStorage、`palette` / `onPalette` を渡せばアプリ側のデータに保存できる）、プラグインの行（色温度などは `extensions` で足す）。色は "#rrggbb" の文字列で、基盤は中身の意味を知らない。操作しても欄・ボタンの位置は動かない（動くのはホイールの印だけ）。色の計算は `color.ts`（parseHex / toHex / rgbToHsv / hsvToRgb / パレット関数）。基準 COLOR。(2) **モード切替の見た目**: Workspace の切替を「枠でひとまとめ（セグメント）」に（Akira さん A 案）。SubTabs に `look: "tabs" | "segment" | "pill"` を追加（既定は従来どおり tabs）。
- English: (1) **Shared colour parts** `ColorPicker` (embeddable) and `colorPanel` (a panel): a hue/saturation wheel (drag, arrow keys) with a brightness slider, R G B sliders with numbers, a hex field and preview, a custom palette (save the current colour / click to apply / select and remove, up to 12, localStorage by default, or pass `palette` / `onPalette` to keep it in the app's own data) and plugin rows (colour temperature etc. through `extensions`). Colours are "#rrggbb" strings; the base does not know what they mean. Nothing moves when you operate it (only the wheel marker). Colour maths in `color.ts`. Criterion COLOR. (2) **Mode switch look**: the Workspace switch is now one framed segment group (Akira's choice A). SubTabs gets `look: "tabs" | "segment" | "pill"` (default stays tabs).
- 移行 / Migration: 不要（加算。Workspace 切替の見た目のみ変わる） / none (additive; only the Workspace switch look changes).

## ui 0.16.1 (2026-12-18) — fix
- 日本語: HeatChart: 描いた列の色が後から変わらないようにした。各行は初めて見たときの色の範囲で一度だけ色を付けて保存し、範囲が広がっても新しい行にしか効かない（これまでは広がるたびに全列が塗り直されて跳んだ）。あわせて、列と行の対応の丸め（浮動小数点）で列が 1 本ずれて飛ぶ不具合を整数計算に直した。基準 HEATSTABLE（8 倍のピークが入っても、すでにある列は同じ色のまま左へずれるだけ）。
- English: HeatChart: columns already drawn never change colour. Each row is coloured once, with the range of the moment it is first seen, and the colour is kept; a widened range only affects new rows (before, every column was repainted at each widening and jumped). Also fixed a floating-point rounding in the column-to-row mapping that made single columns flicker. Criterion HEATSTABLE (an 8x peak enters and the old columns only shift left, same colour).
- 日本語: 画面の見回り（check.mjs）が、SubTabs の測り用の隠し行（aria-hidden・高さ 0）を「文字が切れている」と数えていたのを除き、見回りの全ページに 4 モードの切替バーを入れて 1440・1600・1920 でも確かめる。
- English: The screen sweep (check.mjs) no longer counts SubTabs' hidden measuring row (aria-hidden, height 0) as clipped text, and every sweep page now has a four-mode switch bar so 1440 / 1600 / 1920 are covered.
- 移行 / Migration: 不要（見た目のみ） / none (look only).

## ui / app-kit / timeline-core / lighting 0.16.0 (2026-12-18) — additive
- 日本語: 照明アプリ向けの再生部品（アプリ名なし。Look の中身はアプリのプラグイン）。(1) timeline-core `CueListPlayer`: キューごとのフェード・遅れ・Follow（自動で次へ）、Go / Back / 移動、フェード途中の Go は今の値から、キューが触れないキーは保持（トラッキング）。(2) timeline-core `Chase`: BPM・タップテンポ（直近 4 区間、2 秒空くとやり直し）・1 拍あたりのステップ数・外からの拍で進む `beat()`・ステップ間のクロスフェード。(3) lighting `mixLayers`: 層の重ね合わせ（明るさは HTP・層の不透明度で縮める、色や向きは LTP・不透明度で下からなじませる）。(4) ui `cueListPanel`: キューリスト用の共通パネル（名前・Look 選択・フェード・遅れ・Follow、Go / Back / 追加 / 削除、スペースで Go、フェードの進み棒）。操作しても欄・ボタンの位置は動かない（基準 CUELIST）。
- English: Playback parts for lighting apps (no app names; what a Look contains is the app's plugin). (1) timeline-core `CueListPlayer`: per-cue fade, delay and Follow (auto-go), Go / Back / jump; a Go in mid-fade starts from the current value; keys a cue does not mention are kept (tracking). (2) timeline-core `Chase`: BPM, tap tempo (last 4 intervals, restarts after a 2 s gap), steps per beat, `beat()` for external beats, crossfade between steps. (3) lighting `mixLayers`: stacking of layers (brightness HTP scaled by layer opacity; colour/position LTP blended from below by opacity). (4) ui `cueListPanel`: a shared cue list panel (name, Look choice, fade, delay, Follow; Go / Back / add / remove; space bar = Go; fade progress bar). Nothing moves when you operate it (criterion CUELIST).
- 日本語: (5) 直し: SubTabs の測り用の隠し行が幅いっぱいに収まらず、Workspace が 4 モード以上のとき横はみ出し・文字切れと数えられていた（`width: max-content`）。モードの名前や数が後から変わっても、切替バーは作り直して幅を取り直す。(6) Workspace のモードに `without: ["canvas"]` を指定すると、そのモードではアプリが必須としているパネルを出さずに置ける（Canvas を細い帯に畳まなくてよい）。
- English: (5) Fix: SubTabs' hidden measuring row did not fit its width, which was reported as horizontal overflow / clipped text when a Workspace has four or more modes (`width: max-content`). The switch is rebuilt when the modes' names or count change, so its width is measured again. (6) A Workspace mode may list `without: ["canvas"]`: that mode can leave out panels the app normally requires (no need to fold the Canvas into a thin strip).
- 移行 / Migration: 不要（加算のみ） / none (additive only).

## ui / app-kit 0.15.0 (2026-12-18) — additive
- 日本語: (1) Header のタブ（「Header」の文字のすぐ右）に、等幅・固定幅の短い文字（版・リビジョンなど）を 1 か所出せる口 `tabNote`（ui-core 0.23.0 を取り込み）。`makeLayout` の `headerNote` / `headerNoteChars` で渡す。既定は「リビジョン · ui-core 版」。値が変わっても他は動かず、狭い幅・UI 140 % でも一行。(2) **Workspace（作業モード）**: アプリが `registerWorkspaces(appId, [{ id, ja, en, areas | layout }])` でモード（名前・パネル構成・既定配置）を登録すると、Header に切替（SubTabs）が出る。切り替えるとその配置になり、モードごとに直した配置が覚えられる（ヘッダー ⋯「配置を最初に戻す」はそのモードだけ戻す）。最後に選んだモードは保存。モードが 2 つ未満なら何も出ない。基盤にアプリ名は無く、保存先のキーだけがアプリ ID。
- English: (1) A slot `tabNote` for one short monospaced, fixed-width text (version, revision…) right after the "Header" tab (vendors ui-core 0.23.0); pass `headerNote` / `headerNoteChars` to `makeLayout` (default: "revision · ui-core version"). Nothing moves when it changes; one line at narrow widths and UI 140 %. (2) **Workspaces (working modes)**: an app registers modes with `registerWorkspaces(appId, [{ id, ja, en, areas | layout }])` (name, panel set, default arrangement); a switch (SubTabs) appears in the Header, switching shows that arrangement and the user's edits are remembered per mode ("Reset layout" resets only the current mode). The last mode is saved. With fewer than two modes nothing is drawn. The base has no app names; the app id only keys storage.
- 日本語: (3) Header の枠のあるボタン（Stop all・Simulation など）の外側に上下左右 4px 以上の余白（0.14.1 で上端をそろえた結果、枠が端に接していた）。上端は中身の上端から 4px、狭い幅（600px のタブ表示）でも下に 4px 以上。
- English: (3) Framed Header buttons (Stop all, Simulation…) keep at least 4px to the Header's top, bottom, left and right edges (0.14.1 had put them against the edge); also in the 600px tab mode.
- 日本語: (4) HeatChart の色の範囲を保持する（いま窓にある行から毎回計算し直さない）。広がるときだけ（余白つきで）広げ、描いた列の色が後から変わらない。信号が変わる・履歴が戻ると取り直す。値が動く信号で「最初の出方と 1 秒後にぴくっとなる」のを直す。
- English: (4) HeatChart holds its colour range instead of recomputing it from the rows now in the window; it only widens (with a margin), so columns already drawn never change colour; it restarts when the signal or history restarts. Fixes the jump about 1 s after a moving signal first appears.
- 移行 / Migration: 不要（加算のみ） / none (additive only).

## ui / app-kit 0.14.1 (2026-12-18) — fix
- 日本語: Bubble Display の画面確認で見つかった 3 件。(1) プルダウンの一覧の項目（role=option）の背景を枠なしの規則が透明にしていて、選択中の面が消え、暗い文字が暗い面に載ってコントラスト 1.12 だった。一覧の項目を規則から除外し、ホバーの面を足した（通常・選択中・ホバーで 4.5 以上、ダーク・ライトとも。基準 OPTCONTRAST）。(2) Header の先頭ボタンの上が 4px 空いていた（他のパネルの内容は 0〜1px）。上の余白をなくした（基準 HDRTOP）。(3) HeatChart が、溜まった行数を横幅いっぱいに引き伸ばし、最大 660 行まで縮み続けた。窓の長さを固定し、溜まった分を右寄せで描く（基準 HEATFIX）。
- English: Three fixes from Bubble Display's screen check. (1) The frameless rule made the dropdown list items (role=option) transparent, so the selected item lost its fill and dark text sat on a dark panel (contrast 1.12). List items are now exempt and have a hover fill (≥ 4.5 in normal / selected / hover, dark and light; criterion OPTCONTRAST). (2) The first Header button sat 4px below the top of the Header content (other panels: 0–1px); the top padding is gone (criterion HDRTOP). (3) HeatChart stretched the rows collected so far across the full width and kept shrinking until 660 rows; the window length is now fixed and the collected rows are drawn right-aligned (criterion HEATFIX).
- 移行 / Migration: 不要（見た目のみ） / none (look only).

## shell (2026-12-18) — additive
- 日本語: アプリの main 側ファイルが `startMain({ push })` を書き出すと、`push(id, payload)` が renderer の `nodebaseIO.on(id, cb)` に届く（main → renderer）。基盤は中身を解釈せず運ぶだけ（例: アプリが受けたネットワークのパケット）。
- 移行 / Migration: 不要（互換あり）/ none. English: an app's main-process file may export `startMain({ push })`; `push(id, payload)` reaches the renderer's `nodebaseIO.on(id, cb)`. The base only routes the payload.

## ui / app-kit 0.14.0 (2026-12-18) — additive
- 日本語: 共通アシスタント（Claude とのチャット）の基盤を追加。新パッケージ `@nodebase/assistant` 0.1.0（道具の登録表・指示の実行・Claude API の transport・redact・会話ファイル）、`@nodebase/ui` に `assistantPanel`、`@nodebase/core` 0.3.0 に `history.batchAsync`（1 指示＝1 回の取り消し）、`TextField` に `secret`。アプリが登録した道具だけが Claude に見え、実機に影響する道具（risk "device"）は毎回パネルで人の確認、API キーは KeyStore（OS のキーチェーン）で画面・ログ・保存ファイル・グラフに出さない。edit は既定で「適用待ち」（Apply / Reject）。仕様 `docs/assistant-spec-v0.md`、基準 ASSIST（デモ `#assistant-demo`）。
- English: Foundation of the shared assistant (chat with Claude). New package `@nodebase/assistant` 0.1.0 (tool registry, instruction runner, Claude API transport, redact, conversation file), `assistantPanel` in `@nodebase/ui`, `history.batchAsync` in `@nodebase/core` 0.3.0 (one instruction = one undo step), `secret` on `TextField`. Only tools the app registered are visible to Claude; tools with risk "device" need a person's yes in the panel every time; the API key lives in a KeyStore (OS keychain) and never reaches the screen, logs, saved files or the graph. `edit` is "waiting" by default (Apply / Reject). Spec `docs/assistant-spec-v0.md`, criterion ASSIST (demo `#assistant-demo`).
- 移行 / Migration: 不要 / none.

## ui / app-kit 0.13.0 (2026-12-17) — additive
- 日本語: 共通パネルを作るための標準部品を追加（Output パネル用）。`FieldRow`（左ラベル・同じ行の右に部品、ヒント欄は幅固定）、`TextField`（Enter か外へ出たときに確定、`invalid` で赤枠、`mono`、幅固定）、`MonoValue`（等幅・固定幅の数字）、`reactPanel`（React でパネルを書く）。手順書 `docs/adding-a-panel.md`（日英）。基準 FIELDS（デモ `#fields-demo`）。
- English: Standard parts for building shared panels (for the Output panel): `FieldRow` (label left, control right on one row, fixed-width hint), `TextField` (commits on Enter / blur, `invalid` red frame, `mono`, fixed width), `MonoValue` (monospaced fixed-width numbers), `reactPanel` (write a panel in React). Guide `docs/adding-a-panel.md` (ja/en). Criterion FIELDS (demo `#fields-demo`).
- 移行 / Migration: 不要 / none.

## ui / app-kit 0.12.1 (2026-12-17) — fix
- 日本語: 見た目のそろえ直し（Bubble Display の指摘）。(1) `ToggleButton` を `StatusButton` の toggle と同じ見た目（暗い面＋細枠、ON は淡い色と点）に統一（明るい緑の塗りつぶしをやめた）。(2)(4) `ChoiceButton` は暗い面＋細い枠で、▾ は枠の内側に（区切り線をやめた。枠なしの規則から選択欄だけ除外）。(3) Header の枠は中身の高さに合わせて伸び縮みする（下の空き行が出ない。0.10.1 は伸びるだけだった）。Preferences の左リストの選択も塗りつぶしでなく淡い色＋左の線に。基準 HDRFIT。
- English: Visual unification (Bubble Display feedback). (1) `ToggleButton` now looks like `StatusButton` toggle (dark face + thin frame, faint colour and a dot when ON; no more bright green fill). (2)(4) `ChoiceButton` is a dark face with a thin frame and its ▾ inside the frame (no divider; choice buttons are exempt from the frameless rule). (3) The Header strip follows its content height both ways (no empty row below; 0.10.1 only grew). The Preferences category list uses a faint tint and a left bar instead of a solid fill. Criterion HDRFIT.
- 移行 / Migration: 不要（見た目のみ） / none (look only).

## ui / app-kit 0.12.0 (2026-12-17) — additive
- 日本語: Header の状態ボタンを落ち着いた見た目に整え、標準部品 `StatusButton`（variant: default / toggle / danger / status）を追加。(1) Simulation / Device / Both: 原色の塊をやめ、暗い面＋細い枠、ON のときだけ淡いアクセント色の面と枠、さらに点（●=ON、○=OFF）で色以外でも分かる。(2) Stop all: 赤の細い枠＋赤い文字（押している間・ラッチ中は `on` で赤い面）。(3) 高さ・角丸・文字の太さは他のボタンと同じで、状態で幅は変わらない（`labels` で幅を確保）。アプリの ARM / E-STOP も同じ部品を使う。`ActionButton / ToggleButton / ChoiceButton / StatusButton / Fixed` を `@nodebase/ui` から使えるようにした。基準 STATUSBTN。
- English: The Header state buttons are calmer and there is a new standard component `StatusButton` (variants default / toggle / danger / status). (1) Simulation / Device / Both: no more solid primary-colour blocks; a dark face with a thin frame, a faint accent face and frame only while ON, plus a dot (● on, ○ off) so the state is not told by colour alone. (2) Stop all: thin red frame and red text (a red face while `on`, i.e. held/latched). (3) Same height, radius and weight as the other buttons; the width never changes with the state (`labels` reserves it). Apps use it for ARM / E-STOP. `ActionButton / ToggleButton / ChoiceButton / StatusButton / Fixed` are exported from `@nodebase/ui`. Criterion STATUSBTN.
- 移行 / Migration: 不要。Header の Stop all は塗りつぶしから枠線に変わる見た目の変更 / none; the Header's Stop all changes from a solid red block to a framed button.

## ui / app-kit 0.11.0 (2026-12-17) — additive
- 日本語: 標準部品「SubTabs」（サブタブ）を追加。パネルの中を Controls / Stage / Layout … のように分けるタブ列。パネルのタブと同じ見た目（文字だけ・選択中は太字＋アクセント色の下線、一段小さい文字）。選んでも他のタブや下の部品の位置・幅は動かない（太字の幅をあらかじめ確保）。矢印・Home・End で選べる。幅が足りないときは折り返さず、はみ出したタブが「…」の一覧に入る（一覧は重ねて表示）。選択は `storageKey` で保存。ラベルは `{ja, en}`。UI の大きさを変えても切れない。アプリ名は含まない。使い方: `<SubTabs tabs={[{id:"controls", ja:"操作", en:"Controls"}, …]} storageKey="myapp.perform.tab" value onChange />`。基準 SUBTAB（デモは `#subtabs-demo`）。
- English: New standard component SubTabs: a tab row inside a panel (Controls / Stage / Layout …), drawn like the panel tabs (text only, selected = bold with an accent bar, one size smaller). Selecting never moves other tabs or the parts below (the bold width is reserved). ← → Home End select. When the width is short it never wraps: tabs that do not fit go into a "…" menu (drawn over the UI). The selection is saved under `storageKey`. Labels are `{ja, en}`. Not clipped at larger UI sizes. App-neutral. Criterion SUBTAB (demo at `#subtabs-demo`).
- 移行 / Migration: 不要 / none.

## ui / app-kit 0.10.1 (2026-12-17) — fix
- 日本語: 0.10.0 の不具合 2 件（Bubble Display で発見）。(1) Preferences の選択肢の一覧（言語・テーマ）が窓の下に隠れて選べない: 窓を中央に寄せる指定（transform）が、中の固定配置の一覧の基準を窓に変えてしまっていたので、余白の指定に替えた。(2) 窓 600px 以下のタブ表示で、Header が縦に大きく伸びて本体が下の 4 分の 1 に押し込まれる: ui-core の狭い窓用の積み重ね（各領域 60vh）が効いていたので、タブ表示のときは Header（UI の大きさに追従する固定の高さ）の下に本体が残りを使うよう上書きした。基準 NARROWTAB に両方を追加。(3) UI の大きさ 140 % などで Header のボタンが折り返しても枠の高さが増えず 2 段目が隠れる（アプリの幅広い部品で起きる）: Header の枠が中身に合わせて高くなる（低くはしない）。基準 HDRGROW。
- English: Two 0.10.0 bugs (found in Bubble Display). (1) The Preferences choice lists (language/theme) were hidden below the window: centring the dialog with a transform made it the containing block of the fixed-position list; it now uses a margin. (2) In the ≤600px tab mode the Header grew huge and squeezed the body into the bottom quarter, because ui-core's narrow stacking (60vh per area) applied; in tab mode the Header now has a fixed height that follows the UI size and the body takes the rest. NARROWTAB now checks both. (3) When the Header's buttons wrap to more rows (UI size 140 %, a narrower window, wide app parts) the strip stayed too low and hid the later rows; the Header strip now grows to fit its content (never shrinks). Criterion HDRGROW.
- 移行 / Migration: 不要 / none.

## ui / app-kit 0.10.0 (2026-12-17) — additive
- 日本語: (1) Preferences を Blender 風に作り直した。左に項目（インターフェース／言語とテーマ／プラグイン）、右に詳細。項目を切り替えても窓の大きさと左の欄は動かない。(2) 言語（JA/EN）とテーマ（Light/Dark）のボタンを Header の既定から外し、Preferences の「言語とテーマ」に移した（Header の設定で戻せる）。(3) 窓が 600px 以下に狭いとき、Header 以外のパネルを 1 つの領域のタブにまとめて表示する。広げると元の配置に戻り、保存済みの配置・自動保存は書き換えない。
- English: (1) Preferences is rebuilt Blender-style: a category list on the left (Interface / Language & theme / Plugins) and the details on the right; switching categories never changes the dialog size or the left column. (2) The language (JA/EN) and theme (Light/Dark) buttons are no longer in the Header by default; they live in Preferences → Language & theme (re-addable via the Header settings). (3) When the window is 600px wide or less, all panels except the Header are shown as tabs of one area; widening restores the original arrangement, and the saved layout / autosave are never overwritten by the derived one.
- 移行 / Migration: 不要。Header の既定から lang/theme が消える（保存済みの Header 設定は維持） / none; the Header default no longer lists lang/theme (saved Header settings are kept).

## ui / app-kit 0.9.0 (2026-12-17) — additive
- 日本語: 第三者の点検の残りの一部。(1) パネルの ⋯ メニューの「UI を調整（Ctrl+Shift+E）」と「このパネルの設定…」を全パネルに出す（Canvas・Header にも）。個別の設定が無いパネルは「このパネルに個別の設定はありません」と答える（C8）。(2) Help タブの下に「ショートカットとヒント」を 13 件まとめた（Ctrl+, / Ctrl+Shift+E / Home / Esc、タブの畳み・最大化・ドラッグ、境界のドラッグなど。ノードを選んでいても出る）（C9・C10）。基準 MENU1・HELP2。
- English: Part of the remaining third-party checks. (1) "Adjust UI (Ctrl+Shift+E)" and "Panel settings…" are in every panel's ⋯ menu (Canvas and Header too); a panel with no settings of its own answers "no settings for this panel" (C8). (2) The Help tab gets a "Shortcuts and tips" section with 13 entries (Ctrl+, / Ctrl+Shift+E / Home / Esc, folding, maximizing and dragging tabs, dragging dividers), shown even while a node is selected (C9, C10). Criteria MENU1 and HELP2.
- 移行 / Migration: 不要 / none.

## ui / app-kit 0.8.1 (2026-12-17) — fix
- 日本語: 「UI の大きさ」を 140 % にすると、窓幅 1440px 以下で Header の「Stop all」が折り返しで隠れて見えなくなる不具合を直した（Bubble Display で発見）。Stop all を Header の先頭に置き、どの大きさ・窓幅でも見える。基準 STOPVIS。
- English: Fixed: at UI size 140 %, the Header's "Stop all" was pushed onto a clipped second row and became invisible below about 1440px wide (found in Bubble Display). Stop all now comes first in the Header, so it is visible at every size and width. Criterion STOPVIS.
- 移行 / Migration: 不要 / none.

## ui / app-kit 0.8.0 (2026-12-17) — additive
- 日本語: (1) Preferences に「UI の大きさ」スライダー（80〜140 %、既定 100 %）。ボタン・タブの行・余白・文字・アイコンの大きさ（ui-core のトークン）をまとめて掛け算するので、全体が同じ比率で縮む・伸びる。「窓に合わせる」を入れると、窓が狭いときだけ自動で小さくなる（幅 1280px 未満で最小 85 %）。100 % ではトークンを上書きしない。いままでの「ボタンの高さ」（小・標準・大）はそのまま（名前を「ボタンの高さ」に）。(2) ui-core 0.22.3 を取り込み: 選択中のタブの中に開いている（▾）・畳まれている（▸）の印（タブの長さは変わらない）、分割線に薄いつまみを常に出す（マウスを載せる前から分かる）。基準 PREFSCALE。
- English: (1) Preferences gets a "UI size" slider (80–140 %, default 100 %). It multiplies the ui-core size tokens (controls, tab row, spacing, text, icons) by one factor, so everything shrinks or grows together; "Fit window" shrinks it automatically only when the window is narrow (below 1280px wide, down to 85 %). At 100 % no token is overridden. The old Small / Standard / Large row stays, renamed "Button height". (2) ui-core 0.22.3 vendored: the selected tab shows open (▾) / folded (▸) inside itself (the tab keeps its length), and dividers always show a faint grip (visible before the pointer arrives). Criterion PREFSCALE.
- 移行 / Migration: 不要（互換あり）。viewPrefs に scale・autoFit が増えた（既定で従来どおり）/ none (compatible); viewPrefs gains scale and autoFit (defaults keep the old look).

## ui / app-kit 0.7.2 (2026-12-17) — additive
- 日本語: Header のボタンの間隔を詰めた（間 8px → 4px、ボタンの左右の余白 12px → 8px、外側の余白も詰めた）。日本語・英語とも幅 1100px まで 1 段に収まる。基準 HDR3。
- English: Header buttons are tighter (gap 8px → 4px, button side padding 12px → 8px, outer padding reduced). It stays on one row down to 1100px wide in Japanese and English. Criterion HDR3.
- 移行 / Migration: 不要 / none.

## ui / app-kit 0.7.1 (2026-12-17) — additive
- 日本語: ui-core 0.22.2 を取り込み。パネルの ⋯ メニューに「すべて開く」（畳んだ領域があるときだけ）。Ctrl+クリックで他を全部畳んだあとも 1 回で戻せる。基準 FOLDALL。
- English: ui-core 0.22.2 vendored. "Expand all" in the panel ⋯ menu (only while something is folded): one click undoes a Ctrl+click fold-everything. Criterion FOLDALL.
- 移行 / Migration: 不要（互換あり）/ none (compatible).

## ui / app-kit 0.7.0 (2026-12-17) — additive
- 日本語: (1) ui-core 0.22.1 を取り込み: 畳んだ縦（横）の帯の端にタブを落とすと、隣に畳んだ新しい帯として並ぶ（Timeline・Header も帯の並びに足せる。中央は従来どおり帯のタブ）。(2) Timeline が低いとき（パネルの高さ 250px 未満）の表示: ツールバーを 1 行（ページ・Auto・Freeze・表示の種類・⋯）にし、Record・Trigger・窓・変換・外れ値・CSV/PNG・拡大・凡例の数値は ⋯ の中へ。重複する見出し・「T …」・時刻の行・Fit の行・凡例の「123 / Show all」の行・下の時刻の行をなくし、時刻と周期はグラフの右上に重ねる（Fit はズーム中だけ左上に出る）。凡例だけスクロールする。パラメータ一覧は低い表示ではキー（◆）があるときだけ 2 行ぶん小さく出す（値の編集は Inspector）。高いときは従来のまま。基準 TLLOW1・FOLDDROP を追加。
- English: (1) ui-core 0.22.1 vendored: dropping a tab on the edge of a folded column (row) strip puts it beside it as a new folded strip (Timeline and Header can join the lineup; the middle still joins the strip as a tab). (2) Timeline in a low panel (under 250px): one toolbar row (pages, Auto, Freeze, view type, ⋯) with Record, Trigger, window, transform, robust, CSV/PNG, enlarge and legend values inside ⋯; the duplicate heading, "T …", time row, Fit row, the legend's "123 / Show all" row and the bottom time row are gone, with time and period overlaid at the chart's top right (Fit appears at the top left only while zoomed); only the legend scrolls; the parameter list shows in the low form only when a parameter has keys (◆), as a small 2-row strip (values are edited in the Inspector). Tall panels are unchanged. Criteria TLLOW1 and FOLDDROP added.
- 移行 / Migration: 不要（互換あり）/ none (compatible).

## ui / app-kit 0.6.0 (2026-12-17) — additive
- 日本語: 第三者の点検の残りを反映。(1) ui-core 0.22.0 を取り込み: ほかのパネルを畳んでも Library・Inspector の幅は動かず、空きは Canvas が取る（開き直すと元通り）。パネルを領域の端へドロップするとき、最小の大きさを保てない端はドロップ先にならない（Header が潰れない）。(2) Header のボタン（モード・元に戻す・やり直す・実行・1 ステップ・言語・Preferences・ライト/ダーク・開く・保存・グループ・解除）も UI 調整モード（Ctrl+Shift+E）で並べ替え・非表示でき、Header の ⋯ → 「このパネルの設定」から戻せる（「すべて止める」は対象外で常にある）。基準 FOLD5・ADJ2 を追加。
- 移行 / Migration: 不要（互換あり）。`declarePanelSettings("header", ...)` が増え、登録の `pin: true`（library・inspector）。 / none (compatible). English: ui-core 0.22.0 vendored: folding other panels no longer moves Library / Inspector (Canvas takes the room; unfolding restores everything); an edge drop that would break a minimum size is not a target (the Header is never squashed). The Header's buttons can be reordered and hidden in Adjust UI (Ctrl+Shift+E) and restored from Header ⋯ → Panel settings (Stop all is never adjustable). Criteria FOLD5 and ADJ2 added.

## ui / app-kit 0.5.0 (2026-12-17) — tidy (compatible)
- 日本語: 第三者の点検の整理案を反映。(1) ui-core 0.21.1 を取り込み、パネルの種類メニューは選べる別の種類があるときだけ出す（いまは出ない）。(2) 「Reset layout」は Header の ⋯ メニューの 1 か所だけ（Header のボタンと各パネルの ⋯ の重複を廃止。`ResetLayoutButton` は互換のため残るが何も描かない）。(3) 右の欄のタブを 6 つから 3 つ（Inspector・Help・Tools）に。Debug とプラグインの欄（Training・Bench・Self-test など）は Tools の中の一覧から選ぶ。(4) Timeline の Pause を「❄ 固定 / ▶ 再開」に改名（Header の Pause/Run は実行、Timeline はグラフ表示だけを止めるため）。基準 TIDY1 を追加。
- 移行 / Migration: 不要（互換あり）。プラグインの `slot: "side"` の欄は Tools の一覧に出る。 / none (compatible): plugin `slot: "side"` panels appear in the Tools list. English: tidy from the third-party check. ui-core 0.21.1 vendored (the panel-type menu shows only when another type can be picked). "Reset layout" is one entry in the Header's ⋯ menu only (`ResetLayoutButton` stays for compatibility and renders nothing). The side column has three tabs (Inspector, Help, Tools); Debug and plugin panels are chosen from a list inside Tools. The Timeline's Pause is renamed "❄ Freeze / ▶ Resume" (the Header's Pause/Run is the simulation, the Timeline's stops only the chart). Criterion TIDY1 added.

## ui / app-kit 0.4.2 (2026-12-17) — vendor + criteria
- 日本語: ui-core 0.21.0 を取り込み。畳む操作を 1 つに: 選択中のタブをクリックで畳む（Ctrl+クリックは他をすべて畳む）、畳んだ帯はどこをクリックしても開く。タブ行の < > の畳むボタンと、空白のダブルクリックで畳む操作は廃止。タブの行は全パネル 25px。基準 FOLD4 を追加、FOLD1・FOLD2・FOLD3・HDR1 をタブクリックに合わせて更新。
- 移行 / Migration: 不要 / none. English: ui-core 0.21.0 vendored. One way to fold: click the selected tab (Ctrl+click folds all others); a folded strip opens on a click anywhere. The < > fold button and the double-click fold on the empty row are gone. Tab rows are 25px everywhere. Criterion FOLD4 added; FOLD1, FOLD2, FOLD3 and HDR1 now use the tab click.

## ui / app-kit 0.4.1 (2026-12-16) — vendor + fixes
- 日本語: ui-core 0.21.0 を取り込み。タブの行を狭く（約 29px → 25px、高さは 1 つの値で全パネル共通）。Header をいったん大きくしても元の高さまで戻せる（最小の高さの下限を 96px → 48px、Header は 44px）。全パネルを畳んでも Header は元の高さのまま、帯は Header の直下に上から詰まる（登録の `fixed: true`）。Header の左の「nodebase」表記を削除。Header が開いているときは ■（すべて止める）を出さず、赤い Stop all だけ。畳んだときだけ ■。基準 HDR2・FOLD3 を追加、HDR1・BRAND1 を更新。
- 移行 / Migration: 不要 / none. English: ui-core 0.20.1 vendored. Tab rows are narrower (~29px → 25px, one value for every panel). A Header that was made taller can be shrunk back (height floor 96px → 48px; Header min 44px). Folding every panel keeps the Header at its size and packs the strips right under it (registry `fixed: true`). The "nodebase" label in the Header is gone. The ■ stop-all shows only while the Header is folded (the red Stop all is the only one otherwise). Criteria HDR2 and FOLD3 added; HDR1 and BRAND1 updated.

## ui / app-kit 0.4.0 (2026-12-16) — additive
- 日本語: 上のメニュー（TopBar）を ui-core の部品「Header」にした。他のパネルと同じく畳める（帯になり、帯のどこをクリックしても開く）・動かせる・ドッキングできる。1 つだけで閉じられない。畳んだままでも「すべて止める」はタブ行の ■ から押せ、狭いときは赤いボタンが右端に残る。保存済みの配置には自動で上に足される。`AppSlots.header`、`layout` に `headerPanel: true`。基準 HDR1 を追加、FOLD1・PREF1 は Header 分の番号ずれを直した。
- 移行 / Migration: 不要（互換あり）/ none. English: the top bar is now a ui-core panel "Header": it folds into a strip (opens on a click anywhere), moves and docks like the others; exactly one, not closable. Stop all stays reachable when folded (■ in the tab row; the red button stays at the right edge when narrow). Saved layouts get it wrapped on top automatically. `AppSlots.header`, `headerPanel: true` on `layout`. Criterion HDR1 added; FOLD1 / PREF1 indices adjusted for the extra area.

## app-kit 0.3.3 (2026-12-16) — vendor only
- 日本語: ui-core 0.19.0 を取り込み。横に畳んだパネル（Timeline など上下に並ぶもの）も、縦に畳んだ帯と同じ扱い: 帯のどこをクリックしても 1 クリックで開く、カーソルは押せる形、タイトルは先頭。基準 FOLD2 を縦・横の両方に広げた。
- 移行 / Migration: 不要 / none. English: ui-core 0.19.0 vendored; a panel folded in a row (Timeline etc.) now behaves like one folded in a column (opens on a click anywhere on the strip, pointer cursor, title at the front); criterion FOLD2 covers both.

## app-kit 0.3.2 (2026-12-16) — vendor only
- 日本語: ui-core 0.18.2 を取り込み。縦に畳んだ帯は、文字の部分だけでなく帯のどこをクリックしても開く。基準 FOLD2 を追加（帯の空白部分のクリックで開く）。
- 移行 / Migration: 不要 / none. English: ui-core 0.18.2 vendored; a vertically folded strip opens on a click anywhere on it, not only on the title; criterion FOLD2 added.

## app-kit 0.3.1 (2026-12-16) — vendor only
- 日本語: ui-core 0.18.1 を取り込み。縦に畳んだ帯のタイトルは上合わせ（回転をやめ、畳むボタンの直下から上から下へ読む）。複数タブは縦に並ぶ。基準 FOLD1 に上合わせの検査を追加。
- 移行 / Migration: 不要 / none. English: ui-core 0.18.1 vendored; the title in a vertically folded strip is top-aligned (no rotation, reads top to bottom under the fold button) and several tabs stack vertically; criterion FOLD1 now checks the alignment.

## core / ui / app-kit 0.3.0 (2026-12-15) — additive
- 日本語: Preferences に「Plugins」欄。入っているプラグインの名前・版・ノード/パネル数・説明、オン/オフ（再読み込みで反映、使う人ごとに保存）、オフにすると使えなくなるものと無くなるノードの警告。`Plugin` に `name` `description` `requires` `required` を追加（任意）、`Registry.useAll(plugins, off)` と `registry.plugins`。 / English: Preferences → Plugins: name, version, node / panel counts and description per plugin, on / off (applies after a reload, kept per user), and a warning of what stops working and how many nodes would be missing. `Plugin` gains optional `name`, `description`, `requires`, `required`; `Registry.useAll(plugins, off)` and `registry.plugins`.
- 日本語: パネルごとの設定（パネルの ⋯ → このパネルの設定…）。`declarePanelSettings(panelId, [...])` で項目を宣言し、`usePanelPref` で読む。値は使う人ごと（この端末）に保存し、プロジェクトのファイルには入れない。最初の項目: Library の Recent / Favourites、Timeline の Record・Trigger・CSV/PNG、Inspector の検索欄。ui-core 0.18.0。 / English: Per-panel settings (panel ⋯ → Panel settings…). A panel declares items with `declarePanelSettings`, reads them with `usePanelPref`; values are kept per user (this device), not in the project file. First items: Library Recent / Favourites, Timeline Record / Trigger / CSV·PNG, Inspector search. ui-core 0.18.0.
- 日本語: プラグインのパネルに `slot: "own"` を追加。ホストの配置（ui-core の area）に独立したパネルとして置ける（`AppSlots.own`、`makeLayout` が ui-core の種類として登録）。既定の配置では右の欄のタブにもどる。パネルは各種類 1 つ。`VersionLabel` に `appName`（ウィンドウのタイトル・OS の Window メニュー）を追加。 / English: plugin panels can use `slot: "own"` to get an independent area in the host layout (`AppSlots.own`; `makeLayout` registers each as a ui-core kind; one instance per kind). In the default layout they stay right-column tabs. `VersionLabel` takes `appName` (window title).
- 移行 / Migration: 不要（互換あり）。独立パネルにしたいプラグインは `slot: "own"` にし、アプリは `standard` の木にその kind の area を足す。 / None (compatible). To make a plugin panel independent set `slot: "own"` and add an area of its kind to the app's `standard` tree.

## ui 0.2.0 (2026-12-14)
- 日本語: 選択式（`ChoiceButton`）はクリックで値を変えず、一覧を開いて選ぶ（ui-core 0.14.1 と同じ）。Timeline（ライブ／記録、周期の自動検出、周期重ね、ヒートマップ、スペクトル、記録の保持と書き出し）、新パッケージ `analysis`、Inspector の検索・折りたたみ、Library の折りたたみ、Canvas の真ん中ボタン移動、版の表示を追加。保存形式は変わらない。 / English: `ChoiceButton` opens a list on click and never changes the value on click alone (same as ui-core 0.14.1). Added the Timeline (live/record, auto period, cycle fold, heat map, spectrum, kept recordings, export), the `analysis` package, Inspector search/sections, Library folds, middle-button pan on the Canvas and a build badge. The file format is unchanged.
- 移行 / Migration: 選択式の onChange は一覧から選んだときだけ呼ばれる / `onChange` of a choice fires only when an item is picked from the list.

## 0.2.0 (2026-12-12) — core: breaking
- 日本語: `PanelDef` を ui-core の登録に合わせた（`icon`・`minSize`・`regions`・`minInstances`・`maxInstances`・`poll`）。`slot` は旧形式として 0.2 の間だけ受け付け、0.3 で削除。`mount(container, api, instance?)` の第 3 引数に `PanelInstance`（graphId と状態）。保存形式は v3（`Project`: `graphs`・`docs`・`app`）。v0〜v2 のファイルは読み込み時に `graphs.main` へ自動移行。 / English: `PanelDef` now matches ui-core's registration (`icon`, `minSize`, `regions`, `minInstances`, `maxInstances`, `poll`). `slot` is accepted only during 0.2 and removed in 0.3. `mount(container, api, instance?)` gets a `PanelInstance` (graphId + state). File format v3 (`Project`: `graphs`, `docs`, `app`); v0-v2 files migrate to `graphs.main` on load.
- 移行 / Migration: プラグインは `slot` を消し、必要なら `maxInstances` などを足す。ファイルは `loadProject` で読む（単一グラフは `loadGraph` のまま使える）。/ Plugins drop `slot` and add limits as needed; read files with `loadProject` (`loadGraph` still reads one graph).

## 未リリース / Unreleased
- 日本語: ライセンスを MIT または Apache-2.0 に決め、LICENSE-MIT・LICENSE-APACHE を追加（package.json に license 欄）。 / English: licensed under MIT or Apache-2.0; added LICENSE-MIT and LICENSE-APACHE (license field in package.json).

## 0.1.0 (2026-12-12)
- 日本語: 初めての版固定。保存形式 `schemaVersion` 2（`app` 欄、移行の枠、キー付きパラメータ `tracks`）。/ English: first pinnable release. File format `schemaVersion` 2 (`app` field, migration chain, keyed parameters `tracks`).
- 移行 / Migration: v0・v1 のファイルは読み込み時に自動で v2 になる / v0 and v1 files are upgraded automatically on load.

- timeline-core 0.1.0: 共有の時間軸エンジン（コンポジション・トラック・キュー・Queue）を追加。docs/timeline-core-spec-v0.md / Added the shared timeline engine.

- timeline-core 0.2.0: 時間ノード（sequence）・重ねクリップ（clip・anchor）・往復編集を追加。@nodebase/ui に TimelinePanel（表示・再生位置・キュー操作）を追加 / Added sequence, overlay clips with anchors, round-trip edits; added TimelinePanel to the UI package.
