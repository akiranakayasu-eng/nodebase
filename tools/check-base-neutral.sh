#!/bin/sh
# 基盤（core/ui-model/ui/std）にアプリ名を入れない / the base must not mention any app
cd "$(dirname "$0")/.." || exit 1
BAD='actuator|soft-actuator|lighting|syncplayer|sync-player|paperforge|typeset|DMX|sACN|GDTF|tentacle'
if grep -rniE "$BAD" packages/core/src packages/ui-model/src packages/ui/src packages/std/src; then echo "NG: app-specific words in the base"; exit 1; fi
echo "OK: base is app-neutral"
