// Choreo Scope auto demo (nodebase.demo/1). Dry run on synthetic takes only: it never loads a file, never saves a file, never touches a device (this app has none).
// The two buttons that open a file dialog or download a file (Load…, CSV) are only pointed at.
import { DEMO_SCHEMA, type DemoScenario } from "../../packages/demo/src";
const bi = (en: string, ja: string) => ({ en, ja });
export const choreoScenario: DemoScenario = {
  schema: DEMO_SCHEMA, id: "choreo-tour", title: bi("Choreo Scope: from a take to space-relation traces", "Choreo Scope: テイクから空間との関係の軌跡まで"),
  chapters: [
    { id: "take", title: bi("A take on the table", "テイクを机に載せる"), steps: [
      { id: "take-panel", depth: 1, say: bi("Choreo Scope turns a recording of a dancer into numbers about how the body relates to the room: here is the Choreo panel.", "Choreo Scope は、ダンサーの録画を「体と部屋の関係」の数字にします。これが Choreo パネルです。"), target: { panel: "choreo" }, hold: 1800 },
      { id: "take-synth", depth: 1, say: bi("For trying the screen there is synthetic data. It is not real motion, and the panel says so.", "画面を試すための合成データがあります。実際の人の動きではなく、パネルにもそう表示されます。"), target: { testid: "choreo-sample" }, do: { ui: "click", testid: "choreo-sample" }, hold: 1800 },
      { id: "take-load", depth: 2, say: bi("Load… reads a recording (one JSON frame per line, as the depth camera sends it). The demo only points at it.", "Load… は録画（深度カメラと同じ、1 行に 1 コマの JSON）を読みます。デモでは指すだけです。"), target: { testid: "choreo-load" }, mode: "point", hold: 1800 },
      { id: "take-second", depth: 2, say: bi("A second take is drawn over the first, in another colour, so two takes can be compared.", "2 つ目のテイクは別の色で重ねて描かれ、2 つを見比べられます。"), target: { testid: "choreo-legend" }, do: { ui: "click", testid: "choreo-sample" }, hold: 2000 },
    ] },
    { id: "read", title: bi("Reading the traces", "軌跡を読む"), steps: [
      { id: "read-wall", depth: 1, say: bi("Distance to the nearest wall: how close the dancer is to the edge of the room.", "いちばん近い壁までの距離: 部屋の端にどれだけ近いか。"), target: { testid: "choreo-row-wall" }, hold: 1800 },
      { id: "read-partner", depth: 1, say: bi("Distance to the nearest other person: a duet shows up as a trace that rises and falls.", "いちばん近い相手との距離: デュエットは上がり下がりする線になります。"), target: { testid: "choreo-row-partner" }, hold: 1800 },
      { id: "read-area", depth: 2, say: bi("Floor area covered and reach tell how wide the body spreads.", "床で占める面積と広がりは、体がどれだけ広がるかを表します。"), target: { testid: "choreo-row-footprint" }, hold: 1800 },
      { id: "read-def", depth: 3, say: bi("Every feature is a plain geometric definition; hover a name to read it. No threshold for good or bad is built in until the literature supports one.", "どの特徴量も単純な幾何の定義です（名前に触れると読めます）。良し悪しの閾値は、文献の裏づけが取れるまで入れていません。"), target: { testid: "choreo-row-reach" }, note: bi("No source for any threshold", "閾値の出典はありません"), hold: 2600 },
      { id: "read-room", depth: 3, say: bi("Without a known room the wall trace stays empty: the app never guesses a room size.", "部屋の寸法が分からないと、壁の軌跡は空のままです。部屋の大きさを推測しません。"), target: { testid: "choreo-val-wall" }, hold: 2200 },
    ] },
    { id: "out", title: bi("Taking the numbers out", "数字を取り出す"), steps: [
      { id: "out-csv", depth: 1, say: bi("CSV saves the traces for a spreadsheet. The demo only points at it.", "CSV は軌跡を表計算用に保存します。デモでは指すだけです。"), target: { testid: "choreo-csv" }, mode: "point", hold: 1800 },
      { id: "out-osc", depth: 3, say: bi("The same numbers can be sent as OSC messages (/choreo/p0/wall …) to light or sound; that output is not part of the demo.", "同じ数字は OSC（/choreo/p0/wall など）として照明や音へ送れます。この出力はデモには含まれません。"), target: { testid: "choreo-time" }, hold: 2200 },
      { id: "out-clear", depth: 1, say: bi("Clear puts the table back as it was.", "Clear で机を元に戻します。"), target: { testid: "choreo-clear" }, do: { ui: "click", testid: "choreo-clear" }, hold: 1500 },
    ] },
  ],
};
