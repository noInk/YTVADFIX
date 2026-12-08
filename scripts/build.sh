#!/usr/bin/env sh
# Builds the unsigned XPI from src/ (plus CHANGES.md, required by the MPL) into dist/.
#   sh scripts/build.sh           -> dist/ytvadfix-<version>-unsigned.xpi
#        self-distributed: updates from updates.json on GitHub (update_url); sign it on AMO
#        "On your own" and publish it with the "Release signed XPI" workflow (see README)
#   sh scripts/build.sh --listed  -> dist/ytvadfix-<date>-listed-unsigned.xpi
#        for a listing on addons.mozilla.org: the same files without update_url (AMO refuses it
#        for the add-ons it hosts, and delivers the updates itself); upload it "On this site".
#        Version numbers: GitHub releases always have four numbers (2026.12.8.1, 2026.12.8.2…),
#        the AMO listing gets the bare date of the same code (2026.12.8), so the two channels never
#        share a number (AMO wants them unique across channels). LISTED_VERSION=<YYYY.M.D> picks
#        another date, e.g. for a second listing built from the same day.
set -eu
cd "$(dirname "$0")/.."
VERSION=$(node -p "require('./src/manifest.json').version")
LISTED=no
[ "${1:-}" = "--listed" ] && LISTED=yes
if [ "$LISTED" = yes ]; then
  if [ -n "${LISTED_VERSION:-}" ]; then
    VERSION="$LISTED_VERSION"
  else
    echo "$VERSION" | grep -Eq '^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$' || {
      echo "src/manifest.json has $VERSION: GitHub versions need a fourth number (YYYY.M.D.N), the bare date is for AMO" >&2; exit 1; }
    VERSION=${VERSION%.*}
  fi
  echo "$VERSION" | grep -Eq '^[0-9]+\.[0-9]+\.[0-9]+$' || { echo "invalid listing version: $VERSION (expected YYYY.M.D)" >&2; exit 1; }
  OUT="dist/ytvadfix-$VERSION-listed-unsigned.xpi"
else
  OUT="dist/ytvadfix-$VERSION-unsigned.xpi"
fi
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
mkdir -p dist
cp -R src/. "$TMP/"
cp CHANGES.md "$TMP/"
if [ "$LISTED" = yes ]; then
  node -e '
    const fs = require("fs");
    const f = process.argv[1];
    const m = JSON.parse(fs.readFileSync(f, "utf8"));
    delete m.browser_specific_settings.gecko.update_url;
    m.version = process.argv[2];
    fs.writeFileSync(f, JSON.stringify(m, null, 2) + "\n");
  ' "$TMP/manifest.json" "$VERSION"
fi
rm -f "$OUT"
(cd "$TMP" && zip -q -r -X "$OLDPWD/$OUT" . -x '.*')
echo "built $OUT"
