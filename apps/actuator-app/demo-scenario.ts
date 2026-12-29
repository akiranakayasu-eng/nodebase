// nagi の自動デモ（nodebase.demo/1）。実機・本番出力には触れない（ドライラン、操作は指し示すだけ。出力に関わる ARM / E-STOP は point のみ）。
// Auto demo of this app. It never reaches hardware: output-related controls (ARM, E-STOP) are only pointed at, never pressed.
import { DEMO_SCHEMA, type DemoScenario } from "../../packages/demo/src";
const bi = (en: string, ja: string) => ({ en, ja });
export const nagiScenario: DemoScenario = {
  schema: DEMO_SCHEMA, id: "nagi-tour", title: bi("nagi: from one tentacle to the whole show", "nagi: 1 本から全体の演出まで"),
  chapters: [
    { id: "unit", title: bi("Build: one tentacle", "Build: 1 本の触手を設計する"), steps: [
      { id: "build-mode", depth: 1, say: bi("Build is the first mode: design one tentacle (numbers, wires, cross-section) with its 3D beside it.", "「設計」（Build）は最初のモードです。1 本の触手の数値・線・断面を、3D を見ながら決めます。"), target: { testid: "workspace-bar-build" }, mode: "point", hold: 1500 },
      { id: "unit-view", depth: 1, say: bi("One tentacle with four SMA wires (E, N, W, S), drawn at true scale.", "SMA 線 4 本（東西南北）の触手 1 本を実寸で描きます。"), target: { panel: "actuator.tube3d" }, hold: 1500 },
      { id: "unit-design", depth: 2, say: bi("The Structure panel sets length, diameter and bend. Every tentacle of the show follows.", "構造パネルで長さ・直径・曲げ量を決めます。演出の全部の触手に反映されます。"), target: { panel: "actuator.design" }, hold: 1500 },
      { id: "unit-tube", depth: 2, say: bi("The Tube × SMA panel shows how each wire's contraction bends the silicone tube, as a cross-section and a side view.", "Tube × SMA パネルは、各線の縮みがシリコンチューブをどう曲げるかを、断面図と側面図で見せます。"), target: { panel: "actuator.tubesim" }, hold: 1500 },
      { id: "unit-designview", depth: 1, say: bi("The Structure Viewer is the picture of the same numbers, in its own panel: change a value in Structure and it follows at once.", "構造ビューは同じ数値の絵で、別のパネルにあります。Structure で値を変えると、すぐ追従します。"), target: { panel: "actuator.designview" }, hold: 1500 },
      { id: "unit-voltage", depth: 2, say: bi("The Voltage panel plots the four wires (E, N, W, S) of one unit against time. The supply voltage is a provisional value (orange) until it is measured; the toggle shows what the real device would get: one wire at a time, capped.", "電圧パネルは、1 ユニットの 4 本の線（E・N・W・S）を時間に沿って重ねて描きます。電源電圧は測るまで仮の値（橙）です。切り替えると、実機に出る形（1 度に 1 本、上限つき）になります。"), target: { panel: "actuator.drivegraph" }, hold: 2000 },
      { id: "unit-bench", depth: 2, say: bi("The Bench drives one wire at a time, like the real board.", "Bench は実機と同じく 1 度に 1 本だけ動かします。"), target: { panel: "actuator.bench" }, hold: 1500 },
      { id: "unit-prov", depth: 3, say: bi("Bend per segment and response times are provisional until measured on the real unit.", "1 節の曲げ量と応答時間は、実機で測るまで仮の値です。"), target: { panel: "actuator.design" }, note: bi("Provisional values", "仮の値"), hold: 1800 },
    ] },
    { id: "chain", title: bi("Motion: shapes and clips", "Motion: 形と動きを作る"), steps: [
      { id: "chain-mode", depth: 1, say: bi("Press Motion in the mode bar: shapes and clips for one unit, with Tube 3D and the Voltage graph.", "上のモード欄の「動き」を押します。1 ユニットの形と動きを、Tube 3D と電圧グラフを見ながら作ります。"), target: { testid: "workspace-bar-motion" }, mode: "point", hold: 1800 },
      { id: "unit-poses", depth: 2, say: bi("Poses: pick Straight, Bend E or S-curve, or copy a shape from Tube × SMA. A clip moves from pose to pose and loops, and the preview plays it.", "動きの型: 直立・E に曲げる・S 字を選ぶか、Tube × SMA の形を取り込みます。手順は形から形へ移って繰り返し、プレビューで再生できます。"), target: { panel: "actuator.poses" }, hold: 1800 },
      { id: "unit-chain", depth: 3, say: bi("With 2 or 3 segments, pick a segment and drive its four wires; each segment starts where the previous one ends, so the bends add up in 3D.", "節の数を 2〜3 にすると、節を選んで 4 本の線を動かせます。各節は前の節の先から始まるので、曲がりが 3D で積み重なります。"), target: { testid: "tube-seg" }, mode: "point", hold: 1800 },
      { id: "unit-tube3d", depth: 2, say: bi("The same tube in 3D: drag to orbit, wheel to zoom. Wires turn red as they contract.", "同じチューブを 3D で見ます。ドラッグで回転、ホイールで拡大。縮んだ線は赤くなります。"), target: { panel: "actuator.tube3d" }, hold: 1500 },
      { id: "unit-swarm3d", depth: 1, say: bi("The Motion view shows one unit in 3D (drag to orbit); the whole swarm is in Show.", "Motion では 1 ユニットを 3D で見ます（ドラッグで回転）。群全体は Show モードで見ます。"), target: { panel: "actuator.tube3d" }, hold: 1800 },
    ] },
    { id: "output", title: bi("Output is off by default", "出力は既定で止まっています"), steps: [
      { id: "live-mode", depth: 1, say: bi("Press Live in the mode bar to see the output state (nothing is sent).", "上のモード欄の「本番」を押すと、出力の状態を見られます（実機には何も送りません）。"), target: { testid: "workspace-bar-live" }, mode: "point", hold: 1500 },
      { id: "out-dry", depth: 1, say: bi("Nothing is sent to hardware. The Output panel shows a virtual rig instead.", "実機には何も送りません。Output パネルは偽の実機で状態を見せます。"), target: { panel: "actuator.live" }, hold: 1500 },
      { id: "out-arm", depth: 2, say: bi("ARM is pressed by you, never saved, and off at every start.", "ARM は人が押すもので、保存されず、起動のたびに切れています。"), target: { testid: "arm" }, mode: "point", hold: 1500 },
      { id: "out-estop", depth: 2, say: bi("E-STOP zeroes every unit at once.", "E-STOP は全ユニットを一度に 0 にします。"), target: { testid: "estop" }, mode: "point", hold: 1500 },
    ] },
  ],
};
