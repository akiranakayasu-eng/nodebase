# Chain (multi-segment unit) spec from foundation report 23-B-7 / 連結（多節ユニット）の仕様：財団レポート 23-B-7

[日本語](#日本語) | [English](#english)

## 日本語
出典: 財団レポート 23-B-7（Akira さん提供、2 ページ）§2.4 と図 4・図 5。数値は PDF に無いものを**橙（出典なし）**とする。

**読み取れること（出典あり）**
- 単一のアクチュエータ（シリコンチューブ内に SMA 4 本、径約 5 mm、§2.1）を**直列に接続**して多関節にする（§2.4）。
- 節（Segment）どうしを **Joint** でつなぐ（図 4）。Joint の中を **SMA 線**と **Magnet wire**（エナメル被覆の銅線。先の節の SMA への配線と読める）が通る。図 5 は Joint のカバー無しで、3 節が短い Joint をはさんで一直線に並ぶ。
- 動きは「同一方向の屈曲」「方向変化」「複合方向」の組合せで 3 次元の動きを作り、**位相差制御**で回転的な動きもできる（§2.4）。構造の組合せで動きを設計する、という原理。

**数値は PDF に無い（橙）**: 節の長さ、Joint の長さ・径、節ごとの SMA 線の位置、節間の電流・配線抵抗、節の数の上限（アプリは 3 節まで。ポスターで 1〜3 節を検証）。

**アプリへの取り込み**
- Structure の「節の数」の出典欄にこのレポートを追記。連結は「同じ節を直列に並べ、各節は前の節の先から始まる」（chainBend）。
- 位相差による回転的な動きは、Poses の手順と動きのノード（kind 2: 進む円）に対応。
- Joint の長さ・各節の寸法は橙の入力欄として次に足す（Akira さんの数値待ち）。

## English
Source: foundation report 23-B-7 (provided by Akira, 2 pages), §2.4 and Figs. 4–5. Values the PDF does not give are **orange (no source)**.

**What it says (sourced)**
- A single actuator (4 SMA wires in a silicone tube, about 5 mm, §2.1) is **connected in series** to make a multi-joint structure (§2.4).
- Segments are joined by a **Joint** (Fig. 4); the **SMA wire** and a **magnet wire** (enamelled copper, apparently the lead to the next segment's SMA) pass through it. Fig. 5 shows three segments in a line with short Joints, covers removed.
- Same-direction bending, direction changes and combinations give 3D motion; **phase-difference control** gives rotational motion (§2.4). Motion is designed by combining structure, not by more complex control.

**Not in the PDF (orange):** segment length, Joint length and diameter, wire positions per segment, wiring current/resistance between segments, the maximum number of segments (the app allows 3; the poster verified 1–3).

**In the app**
- The report is added to the Structure "Segments" source. A chain is identical segments in series, each starting where the previous ends (chainBend).
- Rotational motion by phase difference maps to the Poses clip and the motion node (kind 2, travelling circle).
- Joint length and per-segment dimensions come next as orange inputs (waiting for Akira's numbers).
