#!/usr/bin/env bash
# Builds the Ornadoc website from site/ into dist/ with the orna CLI.
#   ORNA=/path/to/orna    use this binary (default: build it from $ORNA_SRC)
#   ORNA_SRC=/path/to/repo the Ornadoc source, also the source of the examples (default ../ornadoc)
#   ORNA_MERMAID=folder|git-url the mermaid plugin, for the diagrams (default ../plugin-mermaid)
#   ORNA_SITEMAP=folder|git-url the sitemap plugin, for sitemap.xml (default ../plugin-sitemap)
#   ORNA_FONTAWESOME=folder|git-url the fontawesome plugin, for the icons (default ../plugin-fontawesome)
#   ORNA_QRCODE=folder|git-url the qrcode plugin, for the examples on its page (default ../plugin-qrcode)
#   ORNA_SKILLS=/path/to/repo the skills repo, for the AI skill (default ../skills; without it, the copy in site/skills/ is used)
#   ORNA_GA=folder|git-url the google-analytics plugin, for analytics and the cookie banner (default ../plugin-google-analytics)
#   ORNA_CODE_COPY=folder|git-url the code-copy plugin, for the Copy button on commands and examples (default ../plugin-code-copy)
set -euo pipefail
cd "$(dirname "$0")"

src="${ORNA_SRC:-../ornadoc}"
orna="${ORNA:-}"
if [[ -z "$orna" ]]; then
  [[ -d "$src" ]] || { echo "set ORNA=/path/to/orna or ORNA_SRC=/path/to/orna-repo" >&2; exit 1; }
  orna="$PWD/.bin/orna"
  (cd "$src" && go build -o "$orna" ./cmd/orna)
fi

# The Templates and showcase pages show orna's own examples: pages, their files, PDFs and sources.
examples=(demo slides animations proposal product-page sales-review pitch)
rm -rf site/examples
if [[ -d "$src/examples" ]]; then
  mkdir -p site/examples
  for f in _disclaimer.orna regions.csv chart.svg deals.csv revenue.csv slides.pptx pitch.pptx animations.pptx; do
    cp "$src/examples/$f" site/examples/
  done
  cp "$src/examples/_disclaimer.orna" site/examples/disclaimer.orna.txt # files starting with _ are not published
  for e in "${examples[@]}"; do
    cp "$src/examples/$e.orna" "$src/examples/$e.pdf" site/examples/
    cp "$src/examples/$e.orna" "site/examples/$e.orna.txt"
    # The source, shown on the example's showcase page.
    { echo '`````markdown'; cat "$src/examples/$e.orna"; echo '`````'; } > "site/examples/_src-$e.orna"
  done
else
  echo "warning: no examples at $src/examples, the Templates and showcase pages will be broken" >&2
fi

# Plugins are installed for this build only. Mermaid comes first: the template PDFs below have diagrams.
export ORNA_PLUGINS="$PWD/.bin/plugins"
rm -rf "$ORNA_PLUGINS"
"$orna" plugin add "${ORNA_MERMAID:-../plugin-mermaid}" >/dev/null

# The Templates page offers each template's PDF and its source as a download.
# A template with its own custom.css is a folder: NAME/index.orna gives NAME.pdf and NAME.orna.txt.
# Four at a time: each PDF starts its own Chrome.
for t in site/templates/*.orna site/templates/*/index.orna; do
  [[ "$t" == site/templates/index.orna ]] && continue
  name="${t%.orna}"; name="${name%/index}"
  cp "$t" "$name.orna.txt"
  printf '%s\0' "$t" "$name.pdf"
done | xargs -0 -n 2 -P 4 bash -c '"$0" build "$1" -o "$2" >/dev/null' "$orna"

# The source of the branded deck, shown on its showcase page.
d=site/templates/brand-deck
{ echo '`````markdown'; cat "$d/index.orna"; echo '`````'; printf '\n**custom.css**\n\n```css\n'; cat "$d/custom.css"; echo '```'; } > "$d/_src.orna"

# The Page settings page shows the full .ornarc, as `orna config` prints it.
{ echo '```yaml'; "$orna" config; echo '```'; } > site/docs/_default-ornarc.orna

# The AI skill comes from the skills repo. The copy kept in git here is for builds without that repo.
skill="${ORNA_SKILLS:-../skills}/skills/ornadoc/SKILL.md"
if [[ -f "$skill" ]]; then
  cp "$skill" site/skills/ornadoc/SKILL.md.txt
elif [[ -n "${ORNA_SKILLS:-}" ]]; then
  echo "ORNA_SKILLS: $skill not found" >&2
  exit 1
fi

# The AI guide shows the cheat sheet from the skill, so there is one copy of it.
sed -n '/^````$/,/^````$/p' site/skills/ornadoc/SKILL.md.txt > site/docs/_cheat-sheet.orna

# sitemap.xml for search engines comes from the sitemap plugin (../plugin-sitemap).
# It lists each page at its seo: url:, so the
# sample documents in examples/, which have none, are left out.
"$orna" plugin add "${ORNA_SITEMAP:-../plugin-sitemap}" >/dev/null
# The :fa[...] icons in the cards and docs need the fontawesome plugin.
"$orna" plugin add "${ORNA_FONTAWESOME:-../plugin-fontawesome}" >/dev/null
# The QR codes page shows its examples drawn.
"$orna" plugin add "${ORNA_QRCODE:-../plugin-qrcode}" >/dev/null
# Google Analytics and the cookie banner: settings under plugins: in site/.ornarc.
"$orna" plugin add "${ORNA_GA:-../plugin-google-analytics}" >/dev/null
# A Copy button on every command and example.
"$orna" plugin add "${ORNA_CODE_COPY:-../plugin-code-copy}" >/dev/null

"$orna" check site
"$orna" build site -o dist

echo "serve dist/ (python3 -m http.server -d dist), or run: $orna preview site"
