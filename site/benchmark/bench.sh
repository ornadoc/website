#!/usr/bin/env bash
# Times orna against pandoc, typst, hugo, mkdocs and marp on one Markdown file:
# build to HTML, build to PDF, and live preview (startup, then edit-to-update),
# each the median of N runs.
#   ./bench.sh [doc.md]      default: sample.md next to this script
#   N=20 ./bench.sh          runs per measurement (default 10), the median is shown
# Tools are taken from PATH; a missing one is reported as "not installed".
# PDF via orna and marp needs Chrome or Chromium (CHROME_PATH for marp).
set -uo pipefail
doc=$(realpath "${1:-$(dirname "$0")/sample.md}")
[[ -f "$doc" ]] || { echo "no such file: $doc" >&2; exit 1; }
N=${N:-10}
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT

now() { date +%s%N; }
median() { sort -n | awk '{a[NR]=$1} END{m=(NR%2)?a[(NR+1)/2]:(a[NR/2]+a[NR/2+1])/2; printf "%.0f", m/1e6}'; }
have() { command -v "$1" >/dev/null; }

# One workspace per tool; hugo and mkdocs get a minimal one-page site.
mkdir -p "$W"/{orna,pandoc,marp,typst,hugo/content,hugo/layouts/_default,mkdocs/docs}
for d in orna pandoc marp typst; do cp "$doc" "$W/$d/doc.md"; done
cp "$doc" "$W/hugo/content/doc.md"; cp "$doc" "$W/mkdocs/docs/index.md"
printf 'baseURL = "http://localhost/"\ntitle = "b"\ndisableKinds = ["taxonomy","term","RSS","sitemap"]\n' > "$W/hugo/hugo.toml"
for l in single list; do echo '<html><body>{{ .Content }}</body></html>' > "$W/hugo/layouts/_default/$l.html"; done
echo 'site_name: b' > "$W/mkdocs/mkdocs.yml"
have pandoc && pandoc "$W/typst/doc.md" -o "$W/typst/doc.typ"

bench() { # label tool dir cmd...
  local label=$1 tool=$2 dir=$3; shift 3
  have "$tool" || { echo "| $label | not installed |"; return; }
  # stdin from /dev/null: marp reads stdin when it is not a terminal
  (cd "$dir" && "$@" </dev/null >/dev/null 2>&1) || { echo "| $label | failed |"; return; } # warm-up
  local t; t=$(for _ in $(seq "$N"); do s=$(now); (cd "$dir" && "$@" </dev/null >/dev/null 2>&1); echo $(( $(now)-s )); done | median)
  echo "| $label | $t ms |"
}

wait_for() { # url text: poll until the server returns text, up to ~15 s
  for _ in $(seq 3000); do curl -fs "$1" 2>/dev/null | grep -q "$2" && return 0; sleep 0.005; done; return 1; }

stop() { # pid url: stop the server and wait until its port is closed, so the next start is timed fairly
  pkill -P "$1" 2>/dev/null; kill "$1" 2>/dev/null; wait "$1" 2>/dev/null
  for _ in $(seq 500); do curl -s -o /dev/null "$2" || return 0; sleep 0.01; done; }

preview() { # label tool file url cmd...
  local label=$1 tool=$2 file=$3 url=$4; shift 4
  have "$tool" || { echo "| $label | not installed | |"; return; }
  echo "BENCH-0" >> "$file"
  local s pid starts="" times=""
  for _ in $(seq "$N"); do # startup: launch, wait for the first page, stop
    s=$(now); "$@" </dev/null >/dev/null 2>&1 & pid=$!
    if ! wait_for "$url" BENCH-0; then echo "| $label | failed | |"; stop $pid "$url"; return; fi
    starts+="$(( $(now)-s ))"$'\n'; stop $pid "$url"
  done
  "$@" </dev/null >/dev/null 2>&1 & pid=$!
  wait_for "$url" BENCH-0 || { echo "| $label | failed | |"; stop $pid "$url"; return; }
  sleep 1
  for i in $(seq "$N"); do
    sed -i "s/BENCH-[0-9]*/BENCH-$i/" "$file"; s=$(now)
    wait_for "$url" "BENCH-$i" && times+="$(( $(now)-s ))"$'\n'
    sleep 0.3
  done
  stop $pid "$url"
  echo "| $label | $(printf '%s' "$starts" | median) ms | $(printf '%s' "$times" | median) ms |"
}

echo "Median of $N runs, $(basename "$doc"), $(uname -sm)"
echo; echo "| Build to HTML | Time |"; echo "|---|---:|"
bench "orna"                 orna   "$W/orna"   orna build doc.md -o out.html
bench "pandoc"               pandoc "$W/pandoc" pandoc -s doc.md -o out.html
bench "hugo (1-page site)"   hugo   "$W/hugo"   hugo --quiet
bench "mkdocs (1-page site)" mkdocs "$W/mkdocs" mkdocs build -q
bench "marp"                 marp   "$W/marp"   marp doc.md -o out.html
echo; echo "| Build to PDF | Time |"; echo "|---|---:|"
bench "orna (Chrome)"        orna   "$W/orna"   orna build doc.md -o out.pdf
bench "pandoc + typst"       typst  "$W/pandoc" pandoc doc.md --pdf-engine=typst -o out.pdf
bench "typst (.typ input)"   typst  "$W/typst"  typst compile doc.typ out.pdf
bench "marp (Chrome)"        marp   "$W/marp"   marp doc.md --pdf -o out.pdf
echo; echo "| Preview | Startup | Edit to update |"; echo "|---|---:|---:|"
preview "orna preview" orna   "$W/orna/doc.md"          http://127.0.0.1:4391/       orna preview "$W/orna/doc.md" -addr 127.0.0.1:4391
preview "hugo server"  hugo   "$W/hugo/content/doc.md"  http://127.0.0.1:4392/doc/   hugo server -s "$W/hugo" -p 4392 --bind 127.0.0.1
preview "mkdocs serve" mkdocs "$W/mkdocs/docs/index.md" http://127.0.0.1:4393/       mkdocs serve -f "$W/mkdocs/mkdocs.yml" -a 127.0.0.1:4393
preview "marp server"  marp   "$W/marp/doc.md"          http://127.0.0.1:4394/doc.md env PORT=4394 marp -s "$W/marp"
