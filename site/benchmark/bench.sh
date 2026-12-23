#!/usr/bin/env bash
# Times orna against pandoc, typst, hugo, mkdocs and marp on Markdown files:
# build to HTML, build to PDF, and live preview (startup, then edit-to-update),
# each the median of N runs.
#   ./bench.sh               sample, large and huge .md.txt next to this script
#   ./bench.sh a.md b.md     your own files
#   N=20 ./bench.sh          runs per measurement (default 10), the median is shown
#   LIMIT=300 ./bench.sh     seconds before one build or preview update is given up (default 120)
# Tools are taken from PATH; a missing one is reported as "not installed".
# PDF via orna and marp needs Chrome or Chromium (CHROME_PATH for marp).
set -uo pipefail
here=$(cd "$(dirname "$0")" && pwd)
[[ $# -gt 0 ]] || set -- "$here"/{sample,large,huge}.md.txt
for f in "$@"; do [[ -f "$f" ]] || { echo "no such file: $f" >&2; exit 1; }; done
N=${N:-10} LIMIT=${LIMIT:-120}
[[ "$N" =~ ^[1-9][0-9]*$ && "$LIMIT" =~ ^[1-9][0-9]*$ ]] || { echo "N and LIMIT must be whole numbers above 0" >&2; exit 1; }
T=$(mktemp -d); pid=""
trap '[[ -z "$pid" ]] || { pkill -P "$pid"; kill "$pid"; } 2>/dev/null; rm -rf "$T"' EXIT
export ORNA_PLUGINS="$T/no-plugins"; mkdir "$ORNA_PLUGINS" # time orna itself, not your plugins

now() { date +%s%N; }
median() { sort -n | awk '{a[NR]=$1} END{m=(NR%2)?a[(NR+1)/2]:(a[NR/2]+a[NR/2+1])/2; printf "%.0f", m/1e6}'; }
have() { command -v "$1" >/dev/null; }

workspace() { # doc: a fresh folder $W with one workspace per tool; hugo and mkdocs get a minimal one-page site
  W=$(mktemp -d -p "$T")
  mkdir -p "$W"/{orna,pandoc,marp,typst,hugo/content,hugo/layouts/_default,mkdocs/docs}
  local f; for f in orna/doc.md pandoc/doc.md typst/doc.md hugo/content/doc.md mkdocs/docs/index.md; do cp "$1" "$W/$f"; done
  # Marp makes slides: start one at each heading, or the whole document lands on a single cut-off slide.
  { printf -- '---\nheadingDivider: 3\n---\n\n'; cat "$1"; } > "$W/marp/doc.md"
  printf 'baseURL = "http://localhost/"\ntitle = "b"\ndisableKinds = ["taxonomy","term","RSS","sitemap"]\n' > "$W/hugo/hugo.toml"
  local l; for l in single list; do echo '<html><body>{{ .Content }}</body></html>' > "$W/hugo/layouts/_default/$l.html"; done
  echo 'site_name: b' > "$W/mkdocs/mkdocs.yml"
  have pandoc && pandoc "$W/typst/doc.md" -o "$W/typst/doc.typ"
}

bench() { # label tool dir cmd...
  local label=$1 tool=$2 dir=$3 i s code times=""; shift 3
  have "$tool" || { echo "| $label | not installed |"; return; }
  for i in $(seq 0 "$N"); do # run 0 is the warm-up
    s=$(now)
    # stdin from /dev/null: marp reads stdin when it is not a terminal
    (cd "$dir" && timeout "$LIMIT" "$@" </dev/null >/dev/null 2>&1); code=$?
    s=$(( $(now)-s ))
    [[ $code -ne 124 ]] || { echo "| $label | over $LIMIT s |"; return; }
    [[ $code -eq 0 ]] || { echo "| $label | failed |"; return; }
    [[ $i -eq 0 ]] || times+="$s"$'\n'
  done
  echo "| $label | $(printf '%s' "$times" | median) ms |"
}

wait_for() { # url text: poll until the server returns text, up to LIMIT seconds
  local end=$(( SECONDS + LIMIT ))
  # not grep -q: it closes the pipe early, which makes curl (and the pipeline) fail on a big page
  while (( SECONDS <= end )); do curl -fs -m "$LIMIT" "$1" 2>/dev/null | grep "$2" >/dev/null && return 0; sleep 0.005; done; return 1; }

stop() { # url: stop the server and wait until its port is closed, so the next start is timed fairly
  pkill -P "$pid" 2>/dev/null; kill "$pid" 2>/dev/null; wait "$pid" 2>/dev/null; pid=""
  for _ in $(seq 500); do curl -s -m 1 -o /dev/null "$1"; [[ $? -eq 7 ]] && return 0; sleep 0.01; done; }

preview() { # label tool file url cmd...
  local label=$1 tool=$2 file=$3 url=$4 i s starts="" times=""; shift 4
  have "$tool" || { echo "| $label | not installed | |"; return; }
  printf '\nBENCH-0\n' >> "$file"
  for i in $(seq 0 "$N"); do # startup: launch, wait for the first page, stop; run 0 is the warm-up
    s=$(now); "$@" </dev/null >/dev/null 2>&1 & pid=$!
    wait_for "$url" BENCH-0 || { echo "| $label | failed | |"; stop "$url"; return; }
    [[ $i -eq 0 ]] || starts+="$(( $(now)-s ))"$'\n'
    stop "$url"
  done
  "$@" </dev/null >/dev/null 2>&1 & pid=$!
  wait_for "$url" BENCH-0 || { echo "| $label | failed | |"; stop "$url"; return; }
  sleep 1
  for i in $(seq "$N"); do
    sed -i "s/BENCH-[0-9]*/BENCH-$i/" "$file"; s=$(now)
    wait_for "$url" "BENCH-$i" || { echo "| $label | $(printf '%s' "$starts" | median) ms | failed |"; stop "$url"; return; }
    times+="$(( $(now)-s ))"$'\n'
    sleep 0.3
  done
  stop "$url"
  echo "| $label | $(printf '%s' "$starts" | median) ms | $(printf '%s' "$times" | median) ms |"
}

echo "Median of $N runs, $(uname -sm)"
for doc in "$@"; do
  workspace "$doc"
  echo; echo "## $(basename "$doc"): $(wc -c < "$doc") bytes, $(wc -l < "$doc") lines"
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
done
