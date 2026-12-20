# @nodebase/herd

[日本語](#日本語) | [English](#english)

## 日本語
群れの「脳」（知覚 → 気分 → 行動）。ノード `herd.brain` が、来場者の位置を受けて個体ごとの `drive`（0..1）・`mood`・位置を出す。出力は既存のアクチュエータ（nagi の Swarm）、照明、粒に渡すだけ。固定個体（触手・チンアナゴ）と動く個体の両方を扱う。ゾーン構造（反発 > 整列＋引力、背後の死角）は Couzin ほか (2002) による。数値は出典の状態を 3 段階（単一出典・未検証／範囲のみ出典／出典なし）で持ち、`provenance.ts` が表示用ラベルを出す（検証済みに見せない）。Couzin 2002 の Table 1 は探索した範囲で、推奨値ではない。基盤（core/ui）にはアプリ名を入れない。ここは基盤の外のプラグイン。

## English
The herd "brain" (perception → mood → action). Node `herd.brain` takes viewer positions and outputs per-individual `drive` (0..1), `mood` and positions; outputs only feed existing actuators (nagi Swarm), lights or particles. Handles anchored individuals (tentacles, garden eels) and free ones. Zone structure (repulsion > orientation + attraction, blind cone) follows Couzin et al. (2002). Every number carries one of three source states (single source, unverified / range only / no source); `provenance.ts` supplies the labels so nothing looks verified. Table 1 of Couzin 2002 lists explored ranges, not recommended values. This is a plugin outside the base.
