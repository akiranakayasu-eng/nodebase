// Herd Studio auto demo (nodebase.demo/1). Dry run only: it points at panels and reads; nothing reaches hardware (this app has no device output at all).
import { DEMO_SCHEMA, type DemoScenario } from "../../packages/demo/src";
const bi = (en: string, ja: string) => ({ en, ja });
export const herdScenario: DemoScenario = {
  schema: DEMO_SCHEMA, id: "herd-tour", title: bi("Herd Studio: a brain for a herd", "Herd Studio: 群れの脳を作って観る"),
  chapters: [
    { id: "brain", title: bi("Brain: perceive, feel, act", "脳: 知覚・気分・行動"), steps: [
      { id: "brain-graph", depth: 1, say: bi("A viewer (two values) goes into the herd brain. The brain gives every individual a mood and a drive.", "来場者の位置（2 つの値）を脳に入れると、個体ごとの気分と駆動が出ます。"), target: { panel: "canvas" }, hold: 1800 },
      { id: "brain-inspector", depth: 2, say: bi("Zones, speed, perception range and mood times are plain parameters. Each one shows where its number comes from.", "ゾーン・速さ・知覚の範囲・気分の時定数は普通のパラメータです。数値の出どころも表示します。"), target: { panel: "inspector" }, hold: 1800 },
      { id: "brain-prov", depth: 3, say: bi("Most numbers say \"no source\". Only the zone structure comes from a paper (Couzin et al. 2002), and one value is unverified until a second source agrees.", "多くの数値は「出典なし」です。ゾーンの構造だけが論文（Couzin ほか 2002）に基づき、値は第 2 の出典が合うまで未検証です。"), target: { panel: "inspector" }, hold: 2200 },
    ] },
    { id: "observe", title: bi("Observe: watch the herd", "観察: 群れを見る"), steps: [
      { id: "obs-view", depth: 1, say: bi("Each dot is an individual, coloured by mood: blue is calm, orange is startled.", "点は個体で、気分で色が変わります。青は落ち着き、橙は驚き。"), target: { panel: "herd.view" }, hold: 1800 },
      { id: "obs-drag", depth: 2, say: bi("Drag in the plot to move the viewer. Nearby individuals react first; the reaction spreads to their neighbours.", "プロット上をドラッグすると来場者が動きます。近い個体が先に反応し、近隣へ広がります。"), target: { panel: "herd.view" }, hold: 2000 },
    ] },
  ],
};
