# チェック体制 / How changes are checked

## 日本語
1. **自動（push のたび、CI）**: 単体テスト、型チェック、ビルド、画面のスモーク、`apps/shell/scripts/ui-check.mjs`（デモの全ノードと、追加できる全種類のノードを選んで、エラーや表示漏れがないかを見る）。
2. **チェック役（作った側とは別のスレッド、Sonnet 5.5）**: 方向が固まった区切りで、アプリを実際に操作して不具合を探し、再現手順つきで GitHub Issue に書く。コードは直さない。
3. **修正（開発スレッド）**: Issue を直し、同じ不具合を自動チェックに足してから閉じる。直すたびのチェック役の再確認はしない。
4. **Akira さん**: 目で見て決めることだけ。

## English
1. **Automatic (CI on every push)**: unit tests, typecheck, build, UI smoke test, and `apps/shell/scripts/ui-check.mjs`, which selects every demo node and every addable node type and looks for errors or missing display.
2. **Checker (a thread separate from the authors)**: at milestones, drives the app, finds bugs and files GitHub issues with reproduction steps. Does not change code.
3. **Fix (development thread)**: fixes the issue and adds the case to the automatic check before closing it.
4. **Akira**: only judgements that need a human eye.
