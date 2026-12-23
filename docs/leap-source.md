# Leap-style hand source (per-bone orientation) / Leap 型の手の入力（骨ごとの向き）
[日本語](#日本語) | [English](#english)

## 日本語
**何か**: `startLeap()`（packages/ui/src/senseLeap.ts）は、Ultraleap Tracking の WebSocket（既定 `ws://127.0.0.1:6437/v6.json`。初代 Leap Motion も Controller 2 も同じ入口）につなぎ、`HandSource` に手を入れます。webcam 版（`startHandTracker`）と同じ `HandSource` なので、`sense.hand` ノードなど既存の読み手がそのまま使えます。違いは、骨ごとの向き `HandBones` が付くことです（`handSource.bones({ side: "right" })`）。
- `HandBones.fingers[親指|人差し指|…]` に 4 本の骨（中手骨・基節・中節・末節）。各骨は両端の点（mm）と basis（骨の x・y・z 軸）。親指の最初の骨は長さ 0 のことがあります。軸は x=右、y=上、z=手前（センサーの座標）。
- `world`（21 点、MediaPipe の並び、m、y 下）も作るので、webcam 版と同じ読み方ができます。
- 接続は人が Start を押したときだけ。失敗は状態の文字列（`unavailable` など）で返り、例外は出ません。
- 試験用: `createLeapRecorder()` で生のフレームを JSON Lines に記録、`replayLeap(jsonl)` で流し直し、`mockLeapFrame(t, bend)` が CI 用の模擬の手を作ります。
**まだ確かめていないこと（実機が無いため）**: (1) フレームの形は v6 の JSON（hands + pointables の `carpPosition`/`mcpPosition`/`pipPosition`/`dipPosition`/`btipPosition`/`bases`）を想定。`hands[].fingers[].bones[]` の形も読みます。実機の記録が出たら、記録を試験に追加して直します。(2) 親指の点の対応（Leap の carp→mcp→pip→dip→tip を CMC・MCP・IP・TIP に当てる）。(3) 手首の点は arm の手首があればそれ、無ければ各指の carp の平均。(4) `f.x`・`f.y` は手のひらの位置を ±200 mm / 高さ 50〜450 mm で 0〜1 にした近似です。

## English
**What**: `startLeap()` (packages/ui/src/senseLeap.ts) connects to the Ultraleap Tracking WebSocket (default `ws://127.0.0.1:6437/v6.json`; the same entry for the first Leap Motion and the Controller 2) and fills a `HandSource`. It is the same `HandSource` as the webcam tracker, so existing readers such as the `sense.hand` node work unchanged. The addition is per-bone orientation, `HandBones` (`handSource.bones({ side: "right" })`).
- `HandBones.fingers[thumb|index|…]` holds 4 bones (metacarpal, proximal, intermediate, distal), each with both end points (mm) and a basis (the bone's x, y, z axes). The thumb's first bone may be zero-length. Axes: x right, y up, z toward the person (the sensor's frame).
- It also fills `world` (21 points in MediaPipe order, metres, y down), so readers of the webcam tracker work as before.
- Nothing connects by itself (a person presses Start). Failures come back as a status string (`unavailable`, …); nothing throws.
- For tests: `createLeapRecorder()` records raw frames as JSON Lines, `replayLeap(jsonl)` plays them again, `mockLeapFrame(t, bend)` makes a synthetic hand for CI.
**Not verified yet (no device)**: (1) the frame shape is assumed to be JSON v6 (hands + pointables with `carpPosition`/`mcpPosition`/`pipPosition`/`dipPosition`/`btipPosition`/`bases`); a `hands[].fingers[].bones[]` shape is read too. When a real recording exists, add it to the tests and fix what differs. (2) The thumb mapping (Leap's carp→mcp→pip→dip→tip onto CMC, MCP, IP, TIP). (3) The wrist point is the arm's wrist when given, else the mean of the fingers' carp points. (4) `f.x`/`f.y` are an approximation: palm position over ±200 mm and 50–450 mm height, mapped to 0..1.
