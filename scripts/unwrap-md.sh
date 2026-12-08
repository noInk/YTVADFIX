#!/bin/sh
# Joins hard-wrapped Markdown lines (as in CHANGES.md, wrapped at ~100 characters) into one line
# per paragraph or list item, for GitHub release notes, where every line break is shown as such.
# List items ("- ", "* ", "1. ", nested ones too), headings, table rows and code blocks are kept
# as they are; a blank line still separates paragraphs. Reads stdin or the given file.
#   sh scripts/unwrap-md.sh signed/NOTES.md
exec awk '
  function flush() { if (buf != "") { print buf; buf = "" } }
  /^[ \t]*```/ { flush(); print; fence = !fence; next }
  fence { print; next }
  /^[ \t]*$/ { flush(); print ""; next }
  /^#/ || /^[ \t]*\|/ { flush(); print; next }
  /^[ \t]*([-*+]|[0-9]+[.)])[ \t]/ || /^[ \t]*>/ { flush(); buf = $0; next }
  {
    if (buf == "") { buf = $0 }
    else { line = $0; sub(/^[ \t]+/, "", line); buf = buf " " line }
  }
  END { flush() }
' "$@"
