# 基準表の確認結果 / Criteria check

| ID | 項目 | 結果 | 詳細 |
|---|---|---|---|
| VIEWASPECT | 共通 3D ビュー（Swarm・Stage）はパネルの高さ・幅を別々に変えても、描画（ビットマップ）の縦横比が箱の縦横比と一致し、円が円のまま（縦に伸びない） | ✗ | aborted: Error: page.goto: net::ERR_HTTP_RESPONSE_CODE_FAILURE at http://localhost:35063/ |
| PICTUREOPS | 2D の絵のビュー（domPictureView）: ホイールで拡大縮小・中ボタンで移動・Home と Fit ボタンで全体に戻る／操作しても隣の部品と箱は動かない | ✗ | aborted: Error: page.goto: net::ERR_HTTP_RESPONSE_CODE_FAILURE at http://localhost:35063/ |
| VIEWOPS | 共通 3D ビュー（Swarm・Stage）: 軸玉・ズーム／移動のつまみ・Fit が出て、押しても箱・隣の部品が動かず、Fit で最初の見え方に戻る | ✗ | aborted: Error: page.goto: net::ERR_HTTP_RESPONSE_CODE_FAILURE at http://localhost:35063/ |

0/3 ✓
