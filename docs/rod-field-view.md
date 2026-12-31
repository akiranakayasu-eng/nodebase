# Rod-field view (stage3d) / 棒の大群ビュー（stage3d）

[日本語](#日本語) | [English](#english)

## 日本語
`@nodebase/stage3d` の `createRodFieldView3D`。曲がる細い棒を数千本、`InstancedMesh` 1 つ（描画 1 回）で物理ベース材質で描く。アプリ名は入れない。依頼元の使い道: 触手の群（実写に近い表示）。調べの記録は [swarm-realistic-render-study.md](swarm-realistic-render-study.md)。

**使い方**
```ts
import { createRodFieldView3D } from "@nodebase/stage3d";
import { attachViewport3D } from "@nodebase/ui-model";
const v = createRodFieldView3D({ canvas });
v.setRods(rods, { length: 110, diameter: 5 });          // rods: { base, dir?, bendDeg, bendAzDeg?, segments? }[]（単位は呼び側で統一、例 mm）
v.setMaterial({ color: 0xe8741c, roughness: 0.45, metalness: 0, opacity: 1 });
const ctl = attachViewport3D(canvas, { home, perspectiveOnly: true, bounds: () => v.bounds(), onChange: () => { v.setView(ctl.state()); v.render(); } });
await v.setHdri("/hdri/studio_small_03_1k.hdr");        // 省略可。省略すると内蔵のスタジオ光
```
- 曲がり: 棒は `dir` に伸び、`bendDeg`（先端の向きの曲がり合計）を `bendAzDeg`（`dir` まわりの向き）の側へ、節数 `segments` の短い円柱で均等に曲げて近似する（純粋な計算は `rodplan.ts`、単体試験あり）。円柱は節より 4% 長く、曲がりの継ぎ目に隙間を作らない。
- 背景は透明。標準のビューポート（`attachViewport3D`）が背景に `--nb-view-bg` を付けるので、UI と別の色で見える。位置は動かない（キャンバスの大きさ固定）。
- Fit は `bounds()` が点（根元・中ほど・先端）を返すので、向きと窓の縦横比に合わせて締まる。

**環境光（HDRI）**
- 既定は three.js の `RoomEnvironment`（MIT、数式で作る室内光。ファイルなし）。
- `setHdri(url | texture)` で等距円筒の `.hdr` に差し替える（`HDRLoader` + `PMREMGenerator`）。素材の候補は Poly Haven（CC0）の小さいもの（例 1k の studio 系）。小さい 1 つを同梱した: `packages/stage3d/assets/hdri/studio_small_03_1k.hdr`（Poly Haven の Studio Small 03、Greg Zaal、**CC0**、1k・約 1.6 MB、出典と md5 は同じフォルダの README.md）。**既定は内蔵のスタジオ光のまま**で、使うときだけ `setHdri(url)` に渡す（Vite なら `import url from "@nodebase/stage3d/assets/hdri/studio_small_03_1k.hdr?url"`）。ほかの HDRI を使うアプリは、自分のフォルダに置いて出典をそのアプリの docs に書く。

**材質の既定値は仮**: 橙 `0xe8741c`、粗さ 0.45、金属度 0、不透明度 1。**出典なし**（見やすさの仮）。実物（シリコン・SMA）の値はアプリが引数で渡す。

**やっていないこと（後の段）**: 影、被写界深度、反射、半透明の内部。

**性能**: 1,500 本 × 8 節 = 12,000 円柱（各 12 角形）が **描画 1 回**（試験 RODS で確認）。クラウドのソフトウェア GL では 1 コマ約 0.45 秒（`apps/shell/demos` の `#rods-demo`、`window.__rods.bench(n)`）。**Pro での測定結果は下の「Pro の実測」**。測り方（自分で測り直すとき）は、基盤の `npm run build:shell:demos` のあと `#rods-demo` を Pro の Chrome で開き、コンソールで `__rods.bench(60)`（ミリ秒/コマ）を読む。測ったらここに日付と機種つきで書く。

**Pro の実測（2026-12-30、nagi の Swarm 3D、Pro = nakaMBP2024）**: 1,500 本×4 節で、rAF の間隔は 10 秒で約 600 コマ、平均 16.67 ms（60 fps、最大 18.8 ms）。Realistic のオンとオフに差はなし。メインスレッドの 1 コマの処理はオフ 4.34 ms／オン 4.38 ms。60 fps は画面の同期の頭打ちで、GPU 時間そのものは未測定（8 節・影つきなどは別に測る）。

## English
`createRodFieldView3D` in `@nodebase/stage3d`: thousands of thin bent rods drawn with PBR materials in ONE `InstancedMesh` (one draw call). App-neutral. First user: a swarm of tentacles (near-photoreal look); the study is in [swarm-realistic-render-study.md](swarm-realistic-render-study.md).

**Usage**: see the code above. Rods are `{ base, dir?, bendDeg, bendAzDeg?, segments? }`, units chosen by the caller (e.g. mm); the common length and diameter are passed to `setRods`; the material is an argument.
- **Bend**: a rod grows along `dir`; its heading turns evenly by `bendDeg` in total towards the side at `bendAzDeg` around `dir`, approximated by `segments` short cylinders (pure maths in `rodplan.ts`, unit-tested). Each cylinder is 4 % longer than its segment so bends show no gap.
- **Background** is transparent; the standard viewport (`attachViewport3D`) puts `--nb-view-bg` behind it, so the view is apart from the UI colour. Nothing moves (the canvas size is fixed).
- **Fit**: `bounds()` returns points (base, middle, tip), so Fit tightens to the view direction and the window's aspect.

**Environment light (HDRI)**: default is three.js `RoomEnvironment` (MIT, procedural, no file). `setHdri(url | texture)` swaps in an equirectangular `.hdr` (`HDRLoader` + `PMREMGenerator`). Candidate: a small Poly Haven (CC0) studio HDRI (1k). One small file is bundled: `packages/stage3d/assets/hdri/studio_small_03_1k.hdr` (Poly Haven "Studio Small 03", Greg Zaal, **CC0**, 1k, about 1.6 MB; source and md5 in the README.md of that folder). **The default stays the built-in studio light**; pass the file to `setHdri(url)` only when wanted (Vite: `import url from "@nodebase/stage3d/assets/hdri/studio_small_03_1k.hdr?url"`). Apps that use another HDRI keep it in their own folder and record its source in their own docs.

**Default material values are placeholders**: orange `0xe8741c`, roughness 0.45, metalness 0, opacity 1. **No source** (just for visibility). The app passes measured values of the real material (silicone, SMA).

**Not done (later stages)**: shadows, depth of field, reflections, translucent interiors.

**Performance**: 1,500 rods × 8 segments = 12,000 cylinders (12-sided each) in **one draw call** (checked by criterion RODS). On the cloud's software GL one frame takes about 0.45 s (`#rods-demo` in `apps/shell/demos`, `window.__rods.bench(n)`). **The Pro result is below ("Pro measurement")**. To measure again yourself: after `npm run build:shell:demos`, open `#rods-demo` in Chrome on the Pro and read `__rods.bench(60)` (ms per frame) in the console. Record the result here with date and machine.

**Pro measurement (2026-12-30, nagi's Swarm 3D, Pro = nakaMBP2024)**: 1,500 rods × 4 segments: about 600 frames in 10 s of rAF, mean interval 16.67 ms (60 fps, max 18.8 ms), no difference between Realistic on and off. Main-thread work per frame: 4.34 ms off / 4.38 ms on. 60 fps is the display-sync ceiling; the GPU time itself is not measured (8 segments, shadows etc. to be measured separately).
