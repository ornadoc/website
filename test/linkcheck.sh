#!/usr/bin/env bash
# Reports links in a built site (default: dist/) that point to missing files or #anchors.
set -uo pipefail
cd "${1:-dist}" || exit 1
bad=0
while IFS= read -r page; do
  dir=$(dirname "$page")
  while IFS= read -r href; do
    case "$href" in http*|mailto:*|"") continue;; esac
    file="${href%%#*}"; file="${file%%\?*}"; anchor=""; [[ "$href" == *#* ]] && anchor="${href#*#}"
    target="$page"; [[ -n "$file" ]] && target="$dir/$file"
    [[ -d "$target" ]] && target="${target%/}/index.html"  # clean URLs: folder/ is folder/index.html
    if [[ ! -f "$target" ]]; then echo "MISSING $page -> $href"; bad=1; continue; fi
    if [[ -n "$anchor" && "$target" == *.html ]] && ! /usr/bin/grep -q "id=\"$anchor\"" "$target"; then echo "ANCHOR  $page -> $href"; bad=1; fi
  done < <(/usr/bin/grep -o 'href="[^"]*"' "$page" | sed 's/^href="//; s/"$//' | sed 's/&amp;/\&/g')
done < <(find . -name '*.html')
exit $bad
