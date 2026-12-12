# 回帰項目 / Regression checklist

Akira さんが指摘した不具合や、実機（Pro）の確認で見つかったことを、**1 行 1 項目で足し、自動の確認に置き換える**。変更のたびに全部通す（差分だけで終えない）。CI の場所: `.github/workflows/ci.yml`（テスト・型・ビルド・スモーク・スイープ・check.mjs）。
Add every issue reported by Akira or found on the real device as one line and turn it into an automated check. Run all of them on every change.

| 日付 | 指摘・発見 | 原因 | 自動の確認（置き場所） |
|---|---|---|---|
| 12/10 | policy ノードが赤いエラー（Pro） | パラメータの既定値をエンジンが補っていなかった | core テスト「param defaults」、スイープの全ノード選択 |
| 12/10 | 1 tick が 686 ms（2001 ノード×3000ch） | 隣接表なし、束の比較が JSON | セルフテスト「性能」（上限 100 ms） |
| 12/11 | キャンバス右のノードが切れる | 初期の全体表示を未測定の大きさで計算 | スイープ「全ノードがキャンバス内（幅 900〜1920）」 |
| 12/11 | スコープが平らな線に見える | 16 本の平均を描いていた | スモーク（スコープの線の本数）※今後追加 |
| 12/11 | ダークでタイトルバー・スクロールバーが明るい | OS 側のテーマ未連動 | Pro の実機確認リスト（下） |
| 12/11 | グループが「Missing plugin」と出る | 登録ノードしか見ていなかった | スモークとスイープ（"Missing plugin" が出ない）、groups テスト |
| 12/11 | グループを選ぶとスコープ・デバッグが空 | 出力が内側のノードにあった | スモーク（w2.out のスコープとデバッグ）、groups テスト |
| 12/11 | 入力欄の Backspace/Delete で選択中のノードが消える | キー処理が入力欄を除外していなかった | check.mjs「typing-safety」 |
| 12/11 | パラメータを編集するとエンジン（時間・状態）が作り直される | 再構築のキーに params を含めていた | check.mjs「param-edit」、core テスト touch() |
| 12/11 | 同じ接続の重複・循環・使用中の入力への二重接続ができる | connect が検査しない | edge.test「history.connect rules」、check.mjs「connect」 |
| 12/11 | 壊れたファイルを開くと例外（画面に何も出ない） | loadGraph が検証せず UI も握りつぶさない | edge.test「loadGraph rejects」、check.mjs「broken-files」 |
| 12/11 | キャンバスが枠線ぶん 2px 広く右端が切れる | getBoundingClientRect で測っていた | check.mjs 表の「horizontal overflow」 |
| 12/11 | ダークで「全停止」の文字が読みにくい（白×珊瑚 3.1:1） | 文字色が固定の白 | check.mjs 表の「low contrast」（4.5:1） |
| 全停止（Akira 12/11） | 全停止を押してもシミュレーションが止まらなかった（ジョブだけ止めていた） | smoke.mjs: 全停止後に tick が増えない → 実行で再開 |
| タイムライン（キー） | キーを打つ・並べ替え・補間・Undo が壊れる | edge.test.ts の tracks、smoke.mjs のキー追加と削除 |
| 配置の作り直しで視点が戻る（Sonnet 確認 2） | 分割線やタブの操作でキャンバスのズーム・位置が初期に戻る | demo/check.mjs: ズーム後に分割線を動かしても大きさが変わらない |
| 壊れた保存データ（確認 8） | plugins/groups/assets の壊れた中身、app が配列、自己ループ、重複辺で例外・保存失敗 | migrate.test.ts の「broken files」 |
| 橋の配置の形（確認 7） | collapsed が無い配置は ui-core が壊れた形として標準に戻す | bridge.test.ts の standardLayout |
| 2 枚のエディタ（設計書 S4） | 別のグラフを開いた 2 枚が混ざる／Inspector が選んだ側に追従しない | demo/check.mjs: 2 枚・グラフ分離・Inspector 追従 |
| Undo 1 本の持ち主（設計書 S4） | 2 文書の編集が作った順に戻らない／持ち主以外が戻る | demo/check.mjs（one.undo の順序）、history.test.ts（onStep・dropOldest） |
| 未知の kind の保存（設計書 S4） | 足りないプラグインのタブで配置全体が標準に戻る・保存で消える | demo/check.mjs: 未知 kind のタブが残る |
| 保存形式 v3 | 複数グラフ・docs・app が往復で崩れる／v2 が main に移らない | project.test.ts |
| ノード画面は React Flow（Akira 12/12） | 見える範囲だけ描くので、拡大後に選んだノードが DOM に無い／全体表示のボタンがノードに重なる／サイズ変化で全体表示が崩れる | smoke.mjs（拡大後に全体表示）、check.mjs（42 通り、ボタンの重なり）、RfCanvas の再フィット |

## 毎回見る基本の条件（スイープが自動で見る）
- 幅 900 / 1024 / 1180 / 1280 / 1440 / 1600 / 1920 で、ページがはみ出さない、全ノードがキャンバスに収まる。
- デモの全ノードを 1 つずつ選び、画面に "Missing plugin"・"NaN"・"undefined"・"[object Object]" が出ない、エンジンのエラーが出ない。
- ブラウザの console にエラーが出ない。
- check.mjs が、ダーク/ライト × 幅 7 段 × 高さ 3 段で、はみ出し・文字の切れ・コントラスト 4.5:1・背景色・スクロールバーの配色・全体表示ボタンとノードの重なりを見る。

## 実機でしか確かめられないこと（Pro の確認リスト）
1. ウィンドウの題名が nodebase、タイトルバーとスクロールバーがダークで、「☀ ライト」で明るくなる。
2. 起動直後にノード 14 個が全部見える。
3. 保存→開くで同じグラフに戻る（Electron のファイル選択）。
4. 「▶ 学習開始」→進捗が出る→「■ 中止」で止まる。

## チェック役（別スレッド）
作った側とは別のスレッドで、コードと回帰項目だけを渡して確認する（成果物と出典の場所だけ渡し、作った側の結論は渡さない）。モデルは Sonnet 5.5。方向が固まった区切りで 1 回。
