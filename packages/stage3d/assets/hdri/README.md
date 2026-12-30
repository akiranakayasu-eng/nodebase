# HDRI bundled with @nodebase/stage3d / 同梱の HDRI

[日本語](#日本語) | [English](#english)

## 日本語
- ファイル: `studio_small_03_1k.hdr`（Radiance HDR、等距円筒、1k、約 1.6 MB）
- 作者: Greg Zaal、配布: Poly Haven — https://polyhaven.com/a/studio_small_03
- ライセンス: **CC0 1.0**（パブリックドメイン相当、表記は不要。https://polyhaven.com/license ）。出典を残すためにここに書いている。
- 取得: 2026-12-30、`https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/studio_small_03_1k.hdr`、md5 `74e6ef69ea9024c2cc25b3a7de8ec2f7`（Poly Haven の API の値と一致）。
- 使い方: 既定の環境光は内蔵のスタジオ光のまま。この HDRI は `createRodFieldView3D(...).setHdri(url)` に URL を渡して使う（Vite なら `import url from "@nodebase/stage3d/assets/hdri/studio_small_03_1k.hdr?url"`）。

## English
- File: `studio_small_03_1k.hdr` (Radiance HDR, equirectangular, 1k, about 1.6 MB)
- Author: Greg Zaal, distributed by Poly Haven — https://polyhaven.com/a/studio_small_03
- Licence: **CC0 1.0** (public-domain dedication; no attribution required, see https://polyhaven.com/license). The source is recorded here anyway.
- Fetched 2026-12-30 from `https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/studio_small_03_1k.hdr`; md5 `74e6ef69ea9024c2cc25b3a7de8ec2f7` (matches Poly Haven's API).
- Use: the default environment light stays the built-in studio room. Pass this file's URL to `createRodFieldView3D(...).setHdri(url)` (with Vite: `import url from "@nodebase/stage3d/assets/hdri/studio_small_03_1k.hdr?url"`).
