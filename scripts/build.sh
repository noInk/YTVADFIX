#!/usr/bin/env sh
# Builds the unsigned XPI from src/ (plus CHANGES.md, required by the MPL) into dist/.
# Usage: ./scripts/build.sh          -> dist/ytvadfix-<version>-unsigned.xpi
# Then sign it on addons.mozilla.org ("On your own" / unlisted) and publish the signed file
# as a GitHub Release asset named ytvadfix-<version>.xpi (see README).
set -eu
cd "$(dirname "$0")/.."
VERSION=$(node -p "require('./src/manifest.json').version")
OUT="dist/ytvadfix-$VERSION-unsigned.xpi"
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
mkdir -p dist
cp -R src/. "$TMP/"
cp CHANGES.md "$TMP/"
rm -f "$OUT"
(cd "$TMP" && zip -q -r -X "$OLDPWD/$OUT" . -x '.*')
echo "built $OUT"
# optional: npx addons-linter "$OUT" --self-hosted
