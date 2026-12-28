---
name: ornadoc
description: Write, check and build Ornadoc (.orna) documents - Markdown plus blocks for designed reports, PDFs, PowerPoint slide decks and web pages. Use when the user asks for an Ornadoc file, or for a report, proposal, slide deck or PDF in a project that has .orna files or the orna command.
license: MIT
---
# Write Ornadoc documents

1. If the project has `.orna` files or an `.ornarc`, read one first and match its style. Do not repeat settings that `.ornarc` already has.
2. Write the document with the cheat sheet below. Use only facts and numbers from the user or their files. Point charts and tables at data files with `src:` instead of copying the numbers.
3. Run `orna check file.orna`. It prints each mistake with its line. Fix them, and any `warn` lines, and run it again until it is clean.
4. Build what the user asked for: `orna build file.orna` (web page), `-o file.pdf`, or `-o file.pptx` for slides. Then look at the result: the check does not find everything (see below).

For a page of a website folder, add `-root <site folder>` to `check` and `build`, so paths that start with `/` resolve.

If `orna` is not installed, say so and point to https://ornadoc.com/docs/getting-started/. PDF export also needs Chrome, Chromium or Edge; `orna install-chrome` downloads a small one (over 100 MB, so ask first). Full reference: https://ornadoc.com/llms.txt

## Cheat sheet

````
Ornadoc (.orna) = Markdown plus blocks. Build: orna build file.orna [-o file.pdf|file.pptx]. Check: orna check file.orna.

Front matter:
---
title: Report title
theme:
  name: light
  accent: "#4f46e5"
vars:
  client: Acme
---
Themes: light dark auto sepia ocean. Use a variable as {{client}}.
Calculated from files (never type a number that a file has), also in the front matter:
data:
  deals: deals.csv
  months:
    src: book.xlsx
    sheet: "2026"
calc:
  won: sum(deals.Value where Stage = Won) | $0,0
  share: won / goal * 100 | 0%   # goal is a number under vars:
  growth: change(months.Revenue) | +0.0%
Then {{won}} in text, titles and chart lines:, and {{ if ge .won .goal }}...{{ end }}. Functions: sum count average median min max first last previous change, and on any formula roundup(won / goal, 2) rounddown(won, -3).

Blocks start with ":::" plus a name and end with ":::". They nest.
::: box tip title:"Title"      types: note info tip success warning danger
::: card title:"Title"
::: grid 3                     each child block becomes a column
::: section background-color:#eef2ff padding:"24px"
::: button href:/page.html
::: figure src:img.png caption:"Text"
::: details title:"Question"
::: tabs  /  ::: tab title:"Name"
::: steps                      (a numbered list inside)
::: timeline                   (a bullet list inside)
::: toc                        (lists ## and ### headings, not #)
::: cover                      full first page in PDFs
::: pagebreak

Charts:
::: chart bar title:"Revenue"  types: bar line area pie donut scatter waterfall funnel heatmap; bar horizontal
labels: Q1, Q2, Q3, Q4
2025: 12, 19, 24, 31
:::
::: chart line src:sales.csv title:"Sales"
:::
(CSV or .xlsx: first row is the header, first column the labels, then numbers; "$1,200", 45% and empty cells work)
::: chart bar src:deals.xlsx sheet:"2026" columns:"Customer, Value" format:"$0,0"
:::
::: chart bar src:deals where:"Stage = Won and Value > 1000" columns:"Region, Value" group:sum
:::
::: chart waterfall total:"2025, 2026"    changes between totals; leave the last total empty
::: chart bar line-series:"Goal"           a series as a line; right-axis:"Margin" right-format:"0%" gives it its own scale
(columns: labels first; delimiter:; for European CSV; format: "0,0" 1,200  "$0.0a" $1.2M  "0.0%" 4.5%  "0,0 kg" 1,200 kg)
(numbers typed in the block have no thousands comma: 1200; leave one empty if it is missing: 12, , 24)
::: chart bar stacked          same data lines as bar
::: chart scatter              data as x y pairs: Series A: 1 2, 3 4
(colors:"#0ea5e9,#f97316" colors the series in order; colors:"#cbd5e1, Q3: #7c3aed" highlights one bar, point, slice or series by name)
(long labels: add legend:bottom to list them in full under the chart)

Tables readers can sort: a ```csv fence (or ```csv src:data.csv, ```excel src:book.xlsx).
Table options: where: columns: group: as in charts; subtotal:Region total:"Value; Margin: average" format:"Value: $0,0; Margin: 0.0%" highlight:"Margin < 0: red"
Inline: :badge[New]{success}  :kbd[Ctrl+S]  :mark[text]  :span[text]{color:#db2777}  :icon[rocket]
Any block takes CSS properties as name:value; quote values with spaces.
Animation: animate:fade|zoom|pop|blur|drop|expand|unfold|slide-up|slide-down|slide-left|slide-right|wipe-right|wipe-left|wipe-up|wipe-down|flip|rotate|roll|swing|skew|bounce|pulse|heartbeat|float|flash|shake|wobble|tada|jello|spin|draw  animate-duration:2s  animate-delay:.5s  animate-repeat:infinite|3
(on a chart, animate:draw reveals the data point by point; PDFs show the final state)
Slides: add "layout: slides" to the front matter and separate slides with "---".
Slide size: pdf: size: "1080px 1350px" (default 1280x720; text scales with the slide).
Spacing: padding, margin, margin-top, margin-right, margin-bottom, margin-left, gap.
````

## Common mistakes

- **Raw HTML is removed**, and an HTML block loses its text too. `orna check` does not report it. Use blocks, `:span[...]` and CSS properties.
- **Do not invent names.** An unknown block, option, property or front matter key is an error. Your own values go under `vars:`.
- **What `orna check` does not report:** an undefined `{{variable}}` or an unknown `:name[text]` (both are printed as typed), a link from a single document to another file that does not exist, and an extra `:::`.
- **Comments** in front matter and `.ornarc` are a `#` and a space, on their own line or after a value: `name: light # note`.
- **Close every block**, except the one-line ones: `figure`, `toc`, `include`, `pages`, `search`, `theme-toggle` and `pagebreak` have no closing `:::`. An extra one closes the block around them.
- **`src:` and image paths** are relative to the document and cannot leave its folder (or the site root). A wrong image path is only a warning, and the image is missing from the PDF.
- **Colors:** set a text `color` whenever you set a fixed `background-color`, or use theme variables such as `var(--surface-2)` and `var(--accent)`, which work in light and dark. On a `var(--accent)` background, set `color:var(--on-accent)`.
- **Charts:** pie, donut, funnel and stacked charts take no negative numbers. A pie or donut shows only the first series of a CSV file.
- **Footnotes** can be defined at the end of the document, or of the slide that uses them, also for text inside blocks. A note defined inside a block works only in that block, and is listed there.
- **Inline labels** are plain text: no Markdown inside `:badge[...]`.
- **Diagrams** in `mermaid` fences need a plugin: `orna plugin add https://github.com/ornadoc/plugin-mermaid`. Without it they show as code, and `orna check` does not check their syntax.
- **PowerPoint slides are exact pictures of the HTML** (needs Chrome), so their text cannot be edited. When the user wants to edit it, add `-editable`: this keeps the content, not the design. Cards become text, an `excel` fence becomes a short placeholder (a `csv` fence stays a table), `pdf: size` is ignored, and includes, SVG and remote images are left out.
- **Slides do not scroll.** Keep each one to a heading and a few short points, a chart or a grid, then look at the PDF for text that does not fit.
