#!/bin/sh
# 基盤（core / ui-model / ui / std）にアプリ名を入れない / the base must not mention any app
# 1) 禁止語（コード・試験）  2) 基盤からアプリ側パッケージへの import 禁止
# 3) 既知の違反は tools/base-neutral-known.txt に書き、増やさない（減らすだけ）
cd "$(dirname "$0")/.." || exit 1
BAD='actuator|soft-actuator|lighting|syncplayer|sync-player|syncmapper|paperforge|typeset|miseru|DMX|sACN|GDTF|tentacle|skeleton[-_ ]?lab|hand-model'
BASE='packages/core packages/ui-model packages/ui packages/std packages/app-kit packages/timeline-core packages/assistant packages/cad packages/analysis packages/demo'
fail=0
hits=$(grep -rniE "$BAD" $BASE --include='*.ts' --include='*.tsx' --include='*.json' --include='*.mjs' --include='*.md' --include='*.css' --include='*.html' --exclude-dir=node_modules)
if [ -n "$hits" ]; then echo "$hits"; echo "NG: app-specific words in the base"; fail=1; fi
imp=$(grep -rnE "from ['\"][^'\"]*(packages/(actuator|lighting|syncplayer|paperforge|skeleton-lab|hand-model)|@nodebase/(actuator|lighting|syncplayer|paperforge|skeleton-lab|hand-model))" $BASE --include='*.ts' --include='*.tsx' --exclude-dir=node_modules)
if [ -n "$imp" ]; then echo "$imp"; echo "NG: the base imports an app package"; fail=1; fi
# 既知の違反。アプリ側の置き場 apps/*-app/ は対象外（そこがアプリ側）。ここに無い新しい箇所は失敗。
found=$(grep -rliE "$BAD" apps packages/testlab --include='*.ts' --include='*.tsx' --include='*.mjs' --exclude-dir=node_modules --exclude-dir='*-app' | sort)
known=$(grep -vE '^\s*(#|$)' tools/base-neutral-known.txt | sort)
new=$(printf '%s\n' "$found" | grep -vxF -f tools/base-neutral-known.txt)
if [ -n "$new" ]; then echo "$new"; echo "NG: new app-specific code outside plugins (apps/, testlab)"; fail=1; fi
[ $fail = 0 ] && echo "OK: base is app-neutral (known debts: $(printf '%s\n' "$known" | grep -c .))"
exit $fail
