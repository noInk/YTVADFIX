#!/bin/sh
# Prints the section of CHANGES.md for a version, without its heading ("## <version>" or
# "## <version> — …"), up to the next "## " heading, with its wrapped lines joined
# (scripts/unwrap-md.sh), ready for GitHub release notes. Exits 1 if the section is missing or empty.
# Used by the CI (for src/manifest.json's version) and by the Release workflow (release notes).
#   sh scripts/changes-section.sh 2026.12.8.1
set -eu
V="$1"
cd "$(dirname "$0")/.."
OUT=$(awk -v v="$V" '
  index($0, "## " v " ") == 1 || $0 == "## " v { on = 1; next }
  on && /^## / { exit }
  on { print }
' CHANGES.md)
if [ -z "$(printf '%s' "$OUT" | tr -d '[:space:]')" ]; then
  echo "CHANGES.md has no section \"## $V\" (or it is empty)" >&2
  exit 1
fi
# without the blank lines around it
printf '%s\n' "$OUT" | sh scripts/unwrap-md.sh | sed -e '/./,$!d' | sed -e :a -e '/^\n*$/{$d;N;ba' -e '}'
