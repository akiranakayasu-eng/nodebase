# timeline-core 仕様 v0 / timeline-core spec v0

[日本語](#日本語) | [English](#english)

## 日本語
共有の時間軸エンジン（`packages/timeline-core`）。UI も入出力も持たない純粋な核で、アプリ名を含まない（`tools/check-base-neutral.sh` の対象）。リアルタイム演出アプリ、Bubble Display などがパッケージとして取り込み、画面・OSC/MIDI/DMX への出力・保存先はアプリ側のプラグインが受け持つ。

**互換の範囲（2026-12-16 Akira さん決定）**: タイムライン型シーケンサー Vezér の公開ヘルプにある機能と操作を参考にした互換。Vezér のファイル形式（.vzr）は読み書きせず、コード・画像・文言も複製しない（EULA が逆解析・派生物を禁じる）。

### モデル
- Project = コンポジション（Composition）の並び＋キュー再生（Queue）設定。Composition = 長さ・FPS・トラック・キュー・作業範囲（loopRange）。
- トラック: value（キーフレーム、linear/step 補間）、flag（時刻にイベント。名前と引数）。出力先は文字列 `target`（アプリが OSC アドレスや DMX チャンネルに対応づける）。
- キュー: 種類 `marker`（目印）/ `stop`（到達で一時停止）。繰り返し `once` / `loop(count)` / `infinite`。ループは「そのキューから次のキュー（無ければ終端）まで」の区間を count 回通す。
- Queue: 有効なら、コンポジションが終わると次を自動再生。`loop` で最後の次は最初へ。

### 操作（OSC の命令名に対応づけやすい形）
`play / pause / stop / stopAll / goto(秒) / gotoNormalized(0〜1) / jumpToCue({index(1始まり)|name}) / playCue / nextCue / prevCue / setCuesEnabled / resetCueStates / triggerComp / triggerNextComp / triggerPrevComp / selectComp`。時間は `advance(dt)` で呼び出し側が進める（時計を読まない＝決定的。dt の刻みに結果が左右されない試験つき）。出力は `OutEvent`（value / flag / cue / comp / transport）の列。

### Mitti 互換の受け口（cue-core #522・osc-core #523）との対応
OSC 名の最終決定は osc-core 側。ここでは操作名だけをそろえる: play/pause/stop/goto/next/previous/first/last/panic は上の操作に 1 対 1 または組み合わせで対応する。返信 `currentCueName`・`cueTimeLeft` はアプリ側が `Player.state` から作る。

### 未確認・仮定（Vezér のデモ版で確かめる）
1. ループの count は「区間を通る合計回数」と仮定（once=1）。Vezér が「追加の回数」の可能性がある。
2. ループ中の stop 型キューは、ループを終えたあとで停止すると仮定。
3. 再生位置がキューの時刻ちょうどにあるとき、再生開始でそのキューが働くと仮定（stop キューへ jump した場合は働かせない）。
4. キーフレーム補間は linear/step のみ（Vezér の補間の全種類は未読）。
5. 時間は秒（float）。タイムコード表示はアプリ側。

## English
`packages/timeline-core` is the shared timeline engine: a pure core with no UI and no I/O, and no app names (checked by `tools/check-base-neutral.sh`). Apps (the real-time show app, Bubble Display, …) embed it as a package; screens, OSC/MIDI/DMX output and storage are app-side plugins.

**Compatibility scope (decided by Akira, 2026-12-16)**: features and operation modelled on the publicly documented behaviour of the timeline sequencer Vezér. The Vezér file format (.vzr) is not read or written, and no code, images or wording are copied (its EULA forbids reverse engineering and derivative works).

**Model**: Project = list of Compositions + Queue settings. A Composition has duration, FPS, tracks, cues and an optional working range. Tracks are `value` (keyframes, linear/step) or `flag` (events at a time); outputs go to a string `target` that the app maps to an OSC address or DMX channel. Cues are `marker` or `stop`, with repeat `once` / `loop(count)` / `infinite`; a loop plays the region from that cue to the next cue (or the end) `count` passes. With Queue on, compositions play in order, optionally wrapping to the first.

**Commands** mirror the OSC surface (play, pause, stop, goto, jumpToCue by 1-based index or name, playCue, next/prev cue, setCuesEnabled, resetCueStates, trigger/select compositions). Time only advances through `advance(dt)`: the engine never reads a clock, so results do not depend on how dt is sliced (tested). Output is a list of `OutEvent`s.

**Assumptions to verify against the Vezér demo**: loop count = total passes; a stop-type looping cue stops after its loop ends; a cue exactly at the start time triggers on play (not after jumping onto a plain stop cue); only linear/step interpolation so far; time is float seconds.

## v0.2（2026-12-18）: 時間ノード（sequence）と clip、画面パネル / v0.2: sequence, clips and the panel

**日本語** 元データは「時間ノード」の並び `Composition.sequence`（各 Segment が id・ref・duration・hold（Go 待ち））。タイムラインはその見え方で、`resolve()` が lane 0 のクリップ（順番に並ぶシーン）と、シーンごとのキュー（Go 待ちは stop キュー、`seq:<id>`）を作る。重ねるクリップ `Composition.clips`（lane ≥ 1）は開始・長さ・参照ノードを持ち、`anchor`（シーン id＋オフセット）を付けるとシーンの並べ替え・長さ変更に追従する。順番・長さ・Go 待ちの編集は `moveSegment / setSegmentDuration / setSegmentHold` で元のノード列に戻り、情報を失わない（試験: 往復一致）。`segmentsFromLane0` は取り込み用の逆変換で、隙間・重なりを `problems` で返す。Player は `materialize()` した合成物を再生する。ユーザー自身のキュー（`seq:` で始まらないもの）は残る。
画面: `@nodebase/ui` の `TimelinePanel`（表示＋再生位置のドラッグ・キューへのジャンプ・クリップ選択・再生/一時停止。編集は次の段）。アプリ名を持たず、アプリは Composition・time を渡し、コールバックで受ける。行の高さは固定（STAB1）、数字は等幅、ホイールで拡大縮小、Shift＋ホイールで横スクロール、日英。

**English** The source of truth is the ordered "time nodes" `Composition.sequence` (each Segment has id, ref, duration, hold = wait for Go). The timeline is a view: `resolve()` builds the lane-0 clips (scenes back to back) and one cue per scene (a Go-wait is a stop cue, id `seq:<id>`). Overlay clips `Composition.clips` (lane ≥ 1) have start, duration and a reference; with an `anchor` (scene id + offset) they follow reordering and resizing of scenes. Edits of order, length and Go-wait go back to the source through `moveSegment / setSegmentDuration / setSegmentHold` without losing information (round-trip tested). `segmentsFromLane0` is the import direction and reports gaps/overlaps as `problems`. The Player plays the `materialize()`d composition; the user's own cues (ids not starting with `seq:`) are kept.
Screen: `TimelinePanel` in `@nodebase/ui` (display, dragging the playhead, jumping to a cue, selecting a clip, play/pause; editing is the next stage). No app names: the app passes the Composition and time and handles callbacks. Fixed row heights (STAB1), tabular figures, wheel zoom, Shift+wheel scroll, Japanese/English.
