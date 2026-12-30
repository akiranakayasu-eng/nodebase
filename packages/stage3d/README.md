# @nodebase/stage3d

[日本語](#日本語) | [English](#english)

## 日本語
物理ベースの 3D 舞台ビュー（three.js、WebGL2）。アプリ名は入れず、アプリは場面（部屋・灯体・人）と、毎フレームの灯体の見た目（明るさ・色）を渡すだけ。配光は `@nodebase/photometry`（ビーム角・フィールド角、または IES の表）から。段階 ①: 床の明かり溜まり、影、AgX、カメラ EV、表示「見やすさ」（既定、自動露出）／「物理」（EV 固定）。②影つきヘイズとビーム、③ゴボ・面光源・ブルーム、④GDTF の値、⑤WebGPU は今後。

## English
Physically based 3D stage view (three.js, WebGL2). App-neutral: the app hands over a scene (room, fixtures, people) and each fixture's look per frame. Distribution comes from `@nodebase/photometry` (beam/field angle or an IES table). Stage 1: floor pools of light, shadows, AgX, camera EV, display "readable" (default, auto exposure) / "physical" (fixed EV). Stage 2 (0.3.0): haze with beam cones cut by shadows (`scene.haze`, `setHaze`). Next: gobo/area light/bloom, GDTF values, WebGPU.

```ts
import { createStageView3D } from "@nodebase/stage3d";
const v = createStageView3D({ canvas, width: 800, height: 500 });
v.setScene({ room: { width: 6, depth: 8, height: 3.5 }, people: [{ x: 0, z: 0.3 }],
  lights: [{ id: "a", position: [-1.2, 3.2, 1.8], pan: 0, tilt: 20, beamDeg: 30, fieldDeg: 60, candela: 30000, name: "Spot 1" }] });
v.setCamera({ yawDeg: 28, pitchDeg: 30, distance: 9, target: [0, 0.8, 0] });
v.setLooks({ a: { intensity: 1, color: [1, 0.8, 0.6] } });   // every frame
v.setDisplay({ mode: "physical", ev: 8 });                    // default "readable"
v.render();
```

## Panel / パネル
```ts
import { stage3dPanel } from "@nodebase/stage3d";
registry.panels.set("stage", stage3dPanel({ scene: () => myScene, looks: () => myLooks, selected: () => sel, onSelect: (id) => select(id) }));
```

## Rod field / 棒の大群
`createRodFieldView3D` draws thousands of bent rods with one InstancedMesh (PBR + environment light, material as an argument). See [docs/rod-field-view.md](../../docs/rod-field-view.md). / 曲がる棒の大群を 1 回の描画で出す部品。
