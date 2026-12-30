# Swarm 3D realistic rendering: study (v0) / Swarm 3D の実写に近い表示: 調べ（v0）

[日本語](#日本語) | [English](#english)

## 日本語
目的: Swarm 3D（1,500 本の群）を、今の線画に加えて、実写に近い見た目でも見られるようにする（切り替え式）。参照先行の規則に従い、先に既にある部品と出典を記録する。値は測っていないものを書かない。

**既にある部品**
- 基盤 `@nodebase/stage3d`（three.js 0.188、物理ベース、AgX トーンマップ、影 PCF、カメラ EV）: 照明の舞台用。`THREE.MeshStandardMaterial` 系と影の設定がある。これを 3D の描画の共通部品の土台にできる。
- Skeleton Lab（hand-model）の HDRI・照明・皮膚材質（`src/view-settings.ts`、`src/hand-scene.ts`）: この環境からは読めない（リポジトリの権限が無い）。次に、手のスレッド経由か権限追加で読み、同じ部品を共通化する候補にする。**未読**。
- 今の Swarm 3D は 2D canvas の線描画（`packages/actuator/src/swarmview.ts`）。three.js は使っていない。

**出典（確かめる先、未読を含む）**
- three.js の `MeshPhysicalMaterial`（clearcoat・sheen・transmission・thickness）、`PMREMGenerator` と HDRI による環境光、`InstancedMesh`（同じ形を大量に描く）、`CSM`/PCF の影、`BokehPass`（被写界深度）、`SSR`/環境マップ反射: three.js 公式ドキュメント（threejs.org/docs）。
- HDRI の素材: Poly Haven（CC0）。
- 実物の質感: シリコンチューブ（半透明〜つや消し）と SMA（金属線）の写真・動画。Tentacles Fever / Parasitic Finger 論文の図と Akira さんの動画が候補。**質感の数値（屈折率・粗さなど）は出典なし → 橙の仮値で入れる**。

**方式の候補（負荷は未測定。Pro で実測してから決める）**
1. 質感だけ: 触手 1,500 本を `InstancedMesh`（円柱）にして物理ベース材質＋HDRI の環境光。影・被写界深度なし。いちばん軽い。
2. 影つき: 1 に、床と触手同士の影を足す。
3. フル: 2 に、反射・被写界深度・半透明を足す。いちばん重い。

**境界**: 描画の共通部品（HDRI 読み込み、環境光、影、`InstancedMesh` の枠）は基盤（ui-core / stage3d）に。触手の材質（シリコンの色・半透明、SMA の金属色）と曲がりの形は nagi 側のプラグイン。位置が動かない規則: 切り替えは固定のボタンで、描画方式を変えてもパネルや枠の位置は動かさない。

## English
Goal: let Swarm 3D (1,500 tentacles) be viewed in a near-photoreal look as well as today's line drawing (switchable). Reference-first: record existing parts and sources before building. No unmeasured values are written as facts.

**Existing parts**
- Base `@nodebase/stage3d` (three.js 0.188, physically based, AgX tone mapping, PCF shadows, camera EV): built for lighting stages; a candidate foundation for a shared 3D renderer.
- Skeleton Lab (hand-model) HDRI / lighting / skin material (`src/view-settings.ts`, `src/hand-scene.ts`): **not read** — this environment has no access to that repository. Next: read it via the hand thread or a granted permission, and make it a candidate for sharing.
- Today's Swarm 3D is a 2D canvas line drawing (`packages/actuator/src/swarmview.ts`); no three.js.

**Sources to check (some unread)**: three.js docs (`MeshPhysicalMaterial` clearcoat / sheen / transmission, `PMREMGenerator` + HDRI, `InstancedMesh`, PCF shadows, `BokehPass`, reflections); Poly Haven (CC0) for HDRI; photos/video of real silicone tubes and SMA wire (Tentacles Fever / Parasitic Finger figures, Akira's videos). **Material numbers (roughness, IOR) have no source → orange provisional values.**

**Candidate methods (cost not measured; to be measured on the Pro)**: 1 texture only (InstancedMesh cylinders, PBR + HDRI environment, no shadows/DOF; lightest); 2 with shadows; 3 full (reflection, depth of field, translucency; heaviest).

**Boundary**: shared parts (HDRI loading, environment light, shadows, InstancedMesh frame) go into the base (ui-core / stage3d); tentacle materials and bend shape stay in the nagi plugin. No layout shift: the switch is a fixed button and changing the method never moves panels or frames.
