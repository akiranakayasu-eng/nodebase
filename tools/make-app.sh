#!/bin/bash
# 試験用の .app を 1 つ作る（macOS）。使い方: tools/make-app.sh <出力フォルダ> [アプリ名]
# 古い版（同じ名前で始まる .app）は、起動中なら SIGTERM で終了してから削除する（強制終了はしない）。実機・ネットワークには何も送らない。
# Build one test .app (macOS). Usage: tools/make-app.sh <out dir> [app name]. Older apps with the same name prefix are quit with SIGTERM (never SIGKILL) and removed.
set -euo pipefail
OUT="${1:?out dir}"; NAME="${2:-nagi}"
cd "$(dirname "$0")/.."
REV="$(git rev-parse --short HEAD)"
npm ci --no-audit --no-fund
npm run build:shell
STAGE="$(mktemp -d)"; trap 'rm -rf "$STAGE"' EXIT
cp -R apps/shell/dist "$STAGE/dist"
printf '{"name":"%s","version":"0.0.0-%s","main":"dist/main.cjs"}\n' "$NAME" "$REV" > "$STAGE/package.json"
EV="$(node -p "require('./package.json').devDependencies.electron.replace(/[^0-9.]/g,'')")"
mkdir -p "$OUT"
# quit and remove older builds (this script's own earlier output only)
for old in "$OUT"/"$NAME"-*.app; do
  [ -e "$old" ] || continue
  for pid in $(pgrep -f "$old/Contents/MacOS" || true); do kill -TERM "$pid" || true; done
  for i in 1 2 3 4 5 6 7 8 9 10; do pgrep -f "$old/Contents/MacOS" >/dev/null || break; sleep 1; done
  if pgrep -f "$old/Contents/MacOS" >/dev/null; then echo "still running, not removed: $old" >&2; else rm -rf "$old"; fi
done
npx --yes @electron/packager "$STAGE" "$NAME-$REV" --platform=darwin --arch="$(uname -m | sed 's/x86_64/x64/')" --electron-version="$EV" --out="$STAGE/out" --overwrite
mv "$STAGE/out/$NAME-$REV-darwin-"*/"$NAME-$REV.app" "$OUT/"
echo "$OUT/$NAME-$REV.app (rev $REV)"
