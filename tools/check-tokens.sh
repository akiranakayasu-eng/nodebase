#!/bin/sh
# 見た目の直書きを増やさない / do not add hard-coded look values
# packages/ui/src の 16 進色（#rgb, #rrggbb）と px 値を数え、ファイルごとに tools/tokens-known.txt の数と比べる。
# 増えたら失敗。減ったら「減ったので既知リストを直して」と知らせる（減らす一方）。theme.ts はトークンの定義そのものなので対象外。
# 直し方: 直書きをトークン（var(--nb-*）に置き換える。減らしたあとは `tools/check-tokens.sh --update` で既知リストを書き直す。
# Counts per file of hex colours and px literals in packages/ui/src; fails when a file goes above the known count (never up, only down).
cd "$(dirname "$0")/.." || exit 1
KNOWN=tools/tokens-known.txt
count() { grep -oE "#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b|[0-9]+(\.[0-9]+)?px" "$1" | wc -l | tr -d ' '; }
now=$(find packages/ui/src -type f \( -name '*.ts' -o -name '*.tsx' -o -name '*.css' \) ! -name 'theme.ts' ! -path '*/node_modules/*' | sort | while read -r f; do n=$(count "$f"); [ "$n" -gt 0 ] && echo "$f $n"; done)
if [ "$1" = "--update" ]; then
  { echo "# 見た目の直書きの既知数（ファイル 数）。減らす一方。tools/check-tokens.sh --update で書き直す / known hard-coded look values per file; only decreases"; printf '%s\n' "$now"; } > "$KNOWN"
  echo "updated $KNOWN"; exit 0
fi
fail=0; total=0; down=0
while read -r f n; do
  [ -z "$f" ] && continue
  total=$((total + n))
  k=$(grep -E "^$f " "$KNOWN" 2>/dev/null | awk '{print $2}'); k=${k:-0}
  if [ "$n" -gt "$k" ]; then echo "NG: $f has $n hard-coded colour/px values, known $k. Use a token (var(--nb-*))."; fail=1; fi
  [ "$n" -lt "$k" ] && down=$((down + 1))
done <<EOF
$now
EOF
[ "$down" -gt 0 ] && echo "NOTE: $down file(s) went down. Run tools/check-tokens.sh --update to lock in the lower counts."
[ $fail = 0 ] && echo "OK: no new hard-coded look values (total now: $total)"
exit $fail
