# AGENTS.md (nodebase)
- 日本語・英語どちらでも可。公開向け文書は和英併記。
- 触ってよいのは Issue に書かれたファイルだけ。他のディレクトリは変更しない。
- コマンド: `npm ci`、`npm test`、`npm run typecheck`（packages/core ができたあとに有効）。
- 合格条件は Issue に書かれたテストが通ること。

## Pro・実機での確認は画面を出さない / Do not steal the foreground (2026-12-11 Akira)
- 日本語: 起動・動作確認は CI の実 Chromium（ヘッドレス）と、窓を出さない起動（Electron の `show:false`／オフスクリーン、または仮想ディスプレイ）で行う。Pro の前面には出さない。入れ替え直後の自動確認も窓なしでできる範囲で済ませる。前面に出すのは、Akira さんが目で見る必要がある確認の直前だけで、出す前に 1 行で伝える。理由: 確認のたびに前面に出ると Akira さんの作業の邪魔になる。
- English: Run launch and behaviour checks headless (CI's real Chromium; Electron with `show:false`/offscreen, or a virtual display). Never bring the app to the foreground on the Pro for routine checks, including right after a swap. Bring it forward only just before a check that needs Akira's eyes, and say so in one line first. Reason: popping windows up disturbs Akira's work.
