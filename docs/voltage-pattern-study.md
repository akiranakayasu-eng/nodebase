# Voltage patterns: prior art and what we take / 電圧パターン: 既存ツールの検討

[日本語](#日本語) | [English](#english)

## 日本語
2026-12-30。公開資料（TouchDesigner 公式 Wiki の LFO CHOP、ui-core の graph-editor-review.md）から書いた。動かして試したものではない。

| ツール | 内容 | 取り入れ |
|---|---|---|
| TouchDesigner LFO CHOP | 波形 6 種（Sine・Gaussian・Triangle・Ramp・Square・Pulse）、Frequency、Amplitude、Offset、Bias（三角・ガウス・矩形の形、矩形では山の幅）、Phase（0.5 で 180°）、Play、Reset | 同じ名前と意味のつまみを持つノード `actuator.lfo4` を nagi 側のプラグインに置く。Pulse の幅は Bias で決める |
| ui-core の Graph Editor | トラックごとの曲線、選択、補間 | Voltage の左に ch（E/N/W/S）を縦に並べる。表示切替に加えて、ON/OFF で電圧そのものを入り切りする |
| 既存の nodebase | `std.sine`、`std.mix`、`timeline.value`（Show の場面切替で使用） | パターンの切り替え・組み合わせは新しい仕組みを作らず、`std.mix` と時間軸の値トラックで行う |

決まり: 基盤（ui-core）に nagi 固有のものを入れない。波形ノードと ch の ON/OFF の保存は nagi 側（`app.actuator-lab`）に置く。

## English
2026-12-30. Written from public documentation (the TouchDesigner wiki's LFO CHOP page, ui-core's graph-editor-review.md); not tried hands-on.

| Tool | What it does | Taken |
|---|---|---|
| TouchDesigner LFO CHOP | Six waveforms (Sine, Gaussian, Triangle, Ramp, Square, Pulse), Frequency, Amplitude, Offset, Bias (shapes triangle/gaussian/square; sets the peak width of a square), Phase (0.5 = 180°), Play, Reset | A node `actuator.lfo4` in the nagi plugin with the same parameter names and meanings. Pulse width comes from Bias |
| ui-core Graph Editor | Per-track curves, selection, interpolation | Channels (E/N/W/S) listed vertically on the left of Voltage. Beyond show/hide, ON/OFF switches the voltage itself on and off |
| Existing nodebase | `std.sine`, `std.mix`, `timeline.value` (used for Show scenes) | Pattern switching and combining reuse `std.mix` and a value track on the timeline; no new mechanism |

Rule: nothing nagi-specific goes into the base (ui-core). The waveform node and the per-channel ON/OFF are kept on the nagi side (`app.actuator-lab`).

## Notes on `actuator.lfo4` / `actuator.lfo4` の注記
- 日本語: TouchDesigner の資料に無い Gaussian の幅と Pulse の幅は、Bias から決める nagi 側の定義（Gaussian の幅 = 0.05 + 0.25×Bias 周期、Pulse の幅 = Bias×25 %）。出典なしの設計値。線ごとの位相（E 0・N 0.75・W 0.5・S 0.25）は E→N→W→S の順に回る円（ユニットの動きと同じ向き）、W=0.5 で線ごとの大きさ gainN=gainS=0 は E–W の往復。
- English: The Gaussian and Pulse widths are not in the TouchDesigner docs; they are nagi's own definitions from Bias (Gaussian width = 0.05 + 0.25×Bias cycles, Pulse width = Bias×25 %): design values without a source. Per-wire phases E 0 / N 0.75 / W 0.5 / S 0.25 give a circle in the order E→N→W→S (same direction as the unit motion); W = 0.5 with per-wire gains gainN = gainS = 0 (a per-wire level: the wire stays off) gives an E–W back-and-forth.
