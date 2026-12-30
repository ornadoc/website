#!/usr/bin/env bash
# Gives an AI agent the same job with Ornadoc and with plain HTML, and prints what each run cost.
#   bash run.sh               both new tasks, 3 runs each way (12 runs, about $6 at list prices)
#   N=1 bash run.sh incident-report     one task, one run each way
# Needs Claude Code (claude), orna and jq. The agents run commands on their own, only in the
# folder results/: use a computer or container where that is fine.
set -euo pipefail
cd "$(dirname "$0")"

model=${MODEL:-claude-opus-5-6}
effort=${EFFORT:-medium}
runs=${N:-3}
skill_url=https://ornadoc.com/skills/ornadoc/SKILL.md.txt

for tool in claude orna jq curl; do
  command -v "$tool" >/dev/null || { echo "install $tool first" >&2; exit 1; }
done

data_for() {
  case $1 in
    library-deck) echo visits.csv survey.csv ;;
    incident-report) echo latency.csv ;;
    business-review-deck | sales-report) echo revenue.csv deals.csv ;;
    *) echo "unknown task: $1" >&2; return 1 ;;
  esac
}

# run <task> <ornadoc|plain> <number>
run() {
  local dir="$PWD/results/$1-$2-$3" prompt files
  [[ ! -e $dir ]] || { echo "$dir exists: move it away first" >&2; return 1; }
  files=$(data_for "$1")
  mkdir -p "$dir/tmp"
  # shellcheck disable=SC2086  # a list of file names without spaces
  cp $files "$dir/"
  prompt=$(<"$1.txt")
  if [[ $2 == ornadoc ]]; then
    mkdir -p "$dir/.claude/skills/ornadoc"
    cp results/SKILL.md "$dir/.claude/skills/ornadoc/SKILL.md"
    prompt+=$'\n\nUse Ornadoc: the `orna` command is installed.'
  fi
  # Only project settings: your own instructions, hooks, plugins and MCP servers stay out.
  # SHELL: with bash, your aliases stay out too. An alias such as "mv -i" waits for an answer nobody gives.
  (cd "$dir" && TMPDIR="$dir/tmp" SHELL="$(command -v bash)" claude -p "$prompt" --model "$model" --effort "$effort" \
    --setting-sources project --strict-mcp-config --no-session-persistence --permission-mode acceptEdits \
    --tools "Bash,Read,Write,Edit,Skill" --allowedTools Bash Read Write Edit Skill \
    --max-budget-usd 4 --output-format json </dev/null >"$dir/result.json") || echo "$1 $2 $3 failed" >&2
}

tasks=("$@")
((${#tasks[@]})) || tasks=(library-deck incident-report)
for task in "${tasks[@]}"; do data_for "$task" >/dev/null; done
mkdir -p results
curl -fsSL "$skill_url" -o results/SKILL.md

for task in "${tasks[@]}"; do
  for ((i = 1; i <= runs; i++)); do
    for way in ornadoc plain; do run "$task" "$way" "$i" & done
  done
  wait # one task at a time, both ways side by side
done

printf '%-22s %-8s %3s %8s %8s %6s %15s\n' task with run 'cost $' seconds turns 'tokens written'
for task in "${tasks[@]}"; do
  for way in ornadoc plain; do
    for ((i = 1; i <= runs; i++)); do
      jq -r '[.total_cost_usd, .duration_ms / 1000, .num_turns, .usage.output_tokens] | @tsv' "results/$task-$way-$i/result.json" |
        while read -r cost seconds turns tokens; do
          LC_ALL=C printf '%-22s %-8s %3d %8.3f %8.0f %6d %15d\n' "$task" "$way" "$i" "$cost" "$seconds" "$turns" "$tokens"
        done
    done
  done
done
echo "Open results/*/index.html and check the pages: a cheap page with wrong numbers is no bargain."
