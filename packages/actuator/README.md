# @nodebase/actuator

[日本語](#日本語) | [English](#english)

## 日本語
SMA ソフトアクチュエータ（触手 1 関節）の熱モデルとノード。`actuator.sma`（過熱保護つき一次遅れ）、`actuator.joint`（A/B/C の先端の振れ）、`actuator.pack10`（10ch への並べ替え。割り当ては仮）。

## English
Thermal model and nodes for the SMA soft actuator (one tentacle joint): `actuator.sma` (first-order response with PIC-style overheat protection), `actuator.joint` (tip deflection from wires A/B/C), `actuator.pack10` (10-channel packing; layout is provisional).

## 実機に近い学習 / Training closer to hardware
`JointEnv` / `trainCem` / 学習ジョブの `envOpts` で、個体差（`randomize`、時定数と変位ゲインのばらつき）、8bit 量子化（`quantize`）、遅れ（`delayFrames`、ネットワークとノードの遅延）を入れられる。既定は理想環境。実測値（BMF150 の曲げ量・熱）が得られたら係数を合わせる。
`envOpts` adds per-wire variation (`randomize`), 8-bit quantization (`quantize`) and latency (`delayFrames`); defaults are the ideal env. Tune the coefficients once BMF150 measurements exist.

## 空間のソース / Spatial sources
`actuator.grid`（cols×rows の位置 0..1）と `actuator.ripple`（中心 cx, cy・trig の立ち上がりで波が広がる駆動 0..1。群衆・インタラクティブの部品）。`actuator.sma` の `drive` へつなぐ。
`actuator.grid` outputs normalized positions; `actuator.ripple` emits an expanding ring from (cx, cy), retriggered by a rising `trig`, ready to feed `actuator.sma`.
