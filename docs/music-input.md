# Music input / 音楽入力 (ui 0.50.0, analysis 0.2.0)

[日本語](#日本語) | [English](#english)

## 日本語
**1 つの特徴量の組** を、曲ファイルとマイクの両方から出す。アプリは固定機能を持たず、ノードを配線する。
| ノード | 出力 |
|---|---|
| `sense.audio.level` | level 0..1 |
| `sense.audio.bands` | low / mid / high、bands（8 帯域）、bass（20–150 Hz） |
| `sense.audio.onset` | onset（打撃・音の立ち上がりで短く 1）、strength（強さ、減衰） |
| `sense.audio.beat` | beat（拍で短く 1）、bpm（0 = 不明）、phase（拍の中の位置 0..1） |
| `sense.audio.intensity` | 盛り上がり 0..1（数秒の長さで見た強さ。サビで上がり、間奏で下がる） |
| `sense.audio.accent` | strength（拍の強さ）、beatInBar（0〜3、0 = 小節頭）、barPhase、downbeat（小節頭のパルス） |
| `sense.audio.envelope` | bass / mid / high の短い包絡、smooth（約 1 秒の緩やかな音量） |
| `sense.audio.section` | section（0 静か / 1 通常 / 2 盛り上がり）、buildup（溜め）、drop（盛り上がり開始のパルス） |
| `sense.audio.rest` | silent（ほぼ無音）、rest（0.5 秒以上新しい音が無い = ブレイク） |
| `sense.audio.song` | playing、paused、position、duration（秒） |

- 音源は Inputs パネルの「音」で選ぶ（マイク／曲ファイル）。曲は解析を 1 回だけ行い、再生位置に合わせて値を出す。マイクと曲は同時に動かさない。
- 純関数: `@nodebase/analysis` の `analyzeMusic` / `musicFrameAt`（曲）、`LiveMusic`（ライブ）。アプリが自前で FFT・拍検出を書かない。
- 既存の解析との関係: アプリ側の曲解析（Bubble Display の `input.music` 等）は、これに置き換えて削除する。LLM 向けの要約（miseru の小節ごとの表・調・区切り）は用途が違うので、アプリ側に残してよい（帯域・拍の計算だけ `analyzeMusic` に寄せられる）。
- 未実装（次の版）: 調（key）・区切り（intro/build/peak/break）、先読み（曲ファイルなら未来の拍が分かる）、マイクの実機（macOS の許可）での確認。

## English
**One feature set**, from a song file or the microphone. Apps keep no analyser of their own; they wire nodes.
(See the table above for the nodes and outputs.)
- The source is chosen in the Audio section of the Inputs panel (Microphone / Song file). A song is analysed once and the values follow the playback position. The microphone and a song never run together.
- Pure functions: `analyzeMusic` / `musicFrameAt` (song) and `LiveMusic` (live) in `@nodebase/analysis`. Apps do not write their own FFT or beat detection.
- Relation to existing analysers: app-side song analysis (e.g. an `input.music` node) is replaced by these nodes and deleted. LLM-oriented summaries (per-bar tables, key, sections) have a different purpose and may stay in the app (they can reuse `analyzeMusic` for bands and beats).
- Not yet: key and sections (intro/build/peak/break), look-ahead (future beats are known for a file), real-microphone check on macOS (permission prompt).

## 先読み / Look-ahead (ui 0.72.0)
- 日本語: 曲ファイルは再生前に全体を解析済みなので、再生位置より先の値を取れる。`songLookahead(dt)`（再生位置 + dt 秒の特徴量。再生中でない・マイクでは `null`）、`songTimeline()`（解析済みの時系列全体）、ノード `sense.audio.ahead`（`ahead` 秒、出力 `available` = 0 のときは先読み不可）。マイクは先読みできないので、アプリは `available` を見て、遅れを許すモード（通常の `sense.audio.*`）に切り替える。
- English: a song is analysed before playing, so values ahead of the position are available: `songLookahead(dt)` (features at position + dt s; `null` when not playing or for the microphone), `songTimeline()` (the whole analysed series) and node `sense.audio.ahead` (`ahead` seconds; `available` = 0 means no look-ahead). The microphone cannot look ahead, so apps read `available` and switch to a delay-tolerant mode (the normal `sense.audio.*`).
