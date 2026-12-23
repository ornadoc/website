#!/usr/bin/env bash
# Writes the two bigger benchmark documents next to this script. No randomness:
# every run gives the same files. They use only Markdown that all the compared
# tools support, so each one does the same work.
#   ./make-docs.sh    writes large.md.txt (40 sections) and huge.md.txt (600 sections)
set -euo pipefail
cd "$(dirname "$0")"

doc() { # title sections
  awk -v title="$1" -v n="$2" '
  function slug(i) { return "section-" i "-" tolower(topic[i % 8]) }
  function link(i) { i = (i - 1 + n) % n + 1; return "[Section " i "](#" slug(i) ")" }
  function table(i, rows, r) {
    print "| Region | Owner | Q1 | Q2 | Change | Status | Source |"
    print "|:-------|:-----:|---:|---:|-------:|--------|--------|"
    for (r = 1; r <= rows; r++)
      printf "| %s %d | Team *%s* | %d | %d | **%.1f%%** | `%s` | [report %d](https://example.com/reports/%d/%d) |\n",
        area[r % 4], r, topic[(i + r) % 8], 100 + (i * 37 + r * 11) % 400, 120 + (i * 53 + r * 7) % 400,
        ((i * 13 + r * 29) % 300) / 10, state[(i + r) % 3], r, i, r
    print ""
  }
  function code(i) {
    if (i % 4 == 0) print "```go\n// Total adds up the orders of one region.\nfunc Total" i "(orders []Order) (sum int) {\n    for _, o := range orders {\n        if o.Region == \"north\" && o.Amount > " i " {\n            sum += o.Amount\n        }\n    }\n    return sum\n}\n```\n"
    if (i % 4 == 1) print "```python\ndef total_" i "(orders, limit=" i "):\n    \"\"\"Add up the orders above the limit.\"\"\"\n    return sum(o.amount for o in orders if o.amount > limit)\n```\n"
    if (i % 4 == 2) print "```sql\nSELECT region, COUNT(*) AS orders, SUM(amount) AS total\nFROM orders\nWHERE quarter = " i % 4 + 1 " AND amount > " i "\nGROUP BY region\nORDER BY total DESC;\n```\n"
    if (i % 4 == 3) print "```json\n{\n  \"id\": " i ",\n  \"region\": \"north\",\n  \"tags\": [\"priority\", \"export\"],\n  \"active\": true\n}\n```\n"
  }
  BEGIN {
    split("Shipping Billing Support Inventory Security Hiring Research", topic, " "); topic[0] = "Planning"
    split("South East West", area, " "); area[0] = "North"
    split("late blocked", state, " "); state[0] = "done"
    print "# " title "\n"
    print "A generated document of " n " sections, used to compare **build** and **preview** times.\n"
    print "## Contents\n"
    for (i = 1; i <= n; i++) print "- " link(i)
    print ""
    for (i = 1; i <= n; i++) {
      print "## Section " i " " topic[i % 8] "\n"
      print "This section covers **" tolower(topic[i % 8]) "** in *week " i "*, with `metric_" i "` as the main number. It follows " link(i - 1) " and leads to " link(i + 1) ". The background is in the [handbook](https://example.com/handbook/" i ") and in [the plan][plan-" i "].\n"
      print "Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor\nincididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis\nnostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.\n"
      table(i, 4 + i % 5)
      print "### Actions " i "\n"
      print "- Review the **open items** with the team\n    - Close what is done\n    - Move the rest to " link(i + 2) "\n        - Tell the owner by *Friday*\n- Update `config/" i ".yaml`\n- Read the [notes](https://example.com/notes/" i ")\n"
      print "1. Plan\n2. Build\n    1. Test it\n    2. Measure it\n3. Ship\n"
      code(i)
      if (i % 2 == 0) { print "### Budget " i "\n"; table(i + 7, 3) }
      if (i % 3 == 0) print "> **Decision " i ":** keep it simple, and write it down.\n>\n> > The longer version is in " link(i - 2) ".\n"
      print "[plan-" i "]: https://example.com/plans/" i " \"Plan " i "\"\n"
    }
    print "## Closing notes\n\nThis is the last paragraph of the document.\n"
  }'
}

doc "Operations Handbook" 40 > large.md.txt
doc "Company Archive" 600 > huge.md.txt
