# THIRD-PARTY / 第三者のソフトウェア

[日本語](#日本語) | [English](#english)

## 日本語
nodebase は次の第三者ソフトウェアを使います。ライセンス全文は各パッケージに同梱されています（`node_modules/<名前>/LICENSE`）。

| 名前 | 版 | ライセンス | 使う所 |
|---|---|---|---|
| @xyflow/react（React Flow） | 12.8.4（固定） | MIT | ノード画面（`packages/ui`）。画面に React Flow の表示が出ます |
| @dagrejs/dagre | 1.1.4（固定） | MIT | ノードの自動整理（`packages/ui`） |
| React / React DOM | ^18.3 | MIT | 画面（`packages/ui`、`apps/*`） |
| ui-core（wasm・JS、`apps/*/vendor/ui-core`） | VERSION を参照 | MIT OR Apache-2.0 | 配置・パネルの核。同じ作者の別パッケージ |

ui-core の Swift 版（UniFFI を使う）を配るときは、UniFFI（MPL-2.0）のソースの在りかを示す義務が ui-core 側にあります。nodebase の JS 版には含まれません。

## English
nodebase uses the third-party software below. Each package ships its full license text (`node_modules/<name>/LICENSE`).

| Name | Version | License | Used for |
|---|---|---|---|
| @xyflow/react (React Flow) | 12.8.4 (pinned) | MIT | The node canvas (`packages/ui`). The React Flow attribution is shown on screen |
| @dagrejs/dagre | 1.1.4 (pinned) | MIT | Auto layout of nodes (`packages/ui`) |
| React / React DOM | ^18.3 | MIT | UI (`packages/ui`, `apps/*`) |
| ui-core (wasm + JS, `apps/*/vendor/ui-core`) | see VERSION | MIT OR Apache-2.0 | Layout and panel core; a sibling package by the same author |

When ui-core's Swift build (which uses UniFFI, MPL-2.0) is distributed, ui-core carries the duty to point to UniFFI's source. The JS build used by nodebase does not include it.
