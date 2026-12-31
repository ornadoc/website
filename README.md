# Ornadoc website

The source of [ornadoc.com](https://ornadoc.com), written entirely in Ornadoc: every page in `site/` is a `.orna` file, built into a static site with `orna build`.

```sh
./build.sh            # check every page, then build site/ into dist/
orna preview site     # live preview with search, at http://127.0.0.1:4321 (or the next free port)
```

Pages have clean addresses (`/plugins/`, not `/plugins.html`): `clean-urls: true` in `site/.ornarc` writes each page as `<name>/index.html`. Serve `dist/` with any web server (`python3 -m http.server -d dist`); opened from disk, folder links show a file listing. All links are relative, so `dist/` works from any folder.

## Requirements

- `bash`
- An `orna` binary, or Go 1.27+ and the Ornadoc source, so `build.sh` can build one
- For the browser tests: Node 22+ and Chrome (`google-chrome`, or set `ORNA_CHROME`)

## Build

The build uses six other [ornadoc](https://github.com/ornadoc) repositories. Clone them next to this one and `./build.sh` finds them:

```sh
git clone https://github.com/ornadoc/ornadoc
git clone https://github.com/ornadoc/plugin-sitemap
git clone https://github.com/ornadoc/plugin-mermaid
git clone https://github.com/ornadoc/plugin-fontawesome
git clone https://github.com/ornadoc/plugin-qrcode
git clone https://github.com/ornadoc/plugin-google-analytics
git clone https://github.com/ornadoc/website
cd website && ./build.sh
```

`build.sh` builds `orna` from source, copies orna's examples into `site/examples/`, installs the mermaid, sitemap, fontawesome, qrcode and google-analytics plugins for this build only, renders each template's PDF, runs `orna check site`, and writes `dist/`.

| Variable | Default | Use |
|----------|---------|-----|
| `ORNA` | built from `ORNA_SRC` into `.bin/orna` | An installed `orna` binary |
| `ORNA_SRC` | `../ornadoc` | The Ornadoc source folder (also the source of the examples) |
| `ORNA_SITEMAP` | `../plugin-sitemap` | The sitemap plugin: a folder or a git URL |
| `ORNA_MERMAID` | `../plugin-mermaid` | The mermaid plugin: a folder or a git URL |
| `ORNA_FONTAWESOME` | `../plugin-fontawesome` | The fontawesome plugin: a folder or a git URL |
| `ORNA_QRCODE` | `../plugin-qrcode` | The qrcode plugin: a folder or a git URL |
| `ORNA_SKILLS` | `../skills` | The skills repo folder, for the AI skill. Without it, the copy in `site/skills/` is used |
| `ORNA_GA` | `../plugin-google-analytics` | The google-analytics plugin: a folder or a git URL |
| `ORNA_CODE_COPY` | `../plugin-code-copy` | The code-copy plugin: a folder or a git URL |

```sh
ORNA=/path/to/orna ./build.sh
ORNA_SITEMAP=https://github.com/ornadoc/plugin-sitemap ORNA_MERMAID=https://github.com/ornadoc/plugin-mermaid ./build.sh
```

## Test

Run the tests after a build:

```sh
test/linkcheck.sh               # every link and #anchor points somewhere
node --test test/*.test.mjs     # in a real Chrome: search, light/dark toggle, icons, QR codes, install scripts, phone layout,
                                # contrast, tap-target and alt-text audit at 390, 768, 1280px
```

## How the site is organised

| Path | What it is |
|------|------------|
| `site/index.orna` | The home page |
| `site/docs/` | The documentation. `docs/index.orna` is the hub: guides, then the reference |
| `site/plugins/` | The plugins list and one page per plugin |
| `site/dev/` | For developers: writing a plugin and the Go library. Docs link to it |
| `site/templates/` | The templates gallery. Each template is one file that builds on its own with the `logo.svg` next to it, or a folder (`brand-deck/index.orna`) when it needs its own `custom.css` |
| `site/examples/` | Filled by `build.sh` from orna's `examples/` folder. Not kept in git |
| `site/benchmarks.orna` | Timings from `benchmark/bench.sh` on three documents: `benchmark/sample.md.txt`, `large.md.txt` and `huge.md.txt` (script and documents are served as downloads) |
| `site/compare.orna` | Ornadoc next to Markdown, MDX and AsciiDoc |
| `site/skills/ornadoc/SKILL.md.txt` | The AI skill, copied by `build.sh` from the [skills](https://github.com/ornadoc/skills) repo when it is next to this one: change it there, then commit the copy here. Its cheat sheet is also the one on the AI guide: `build.sh` copies it there |
| `site/img/`, `site/fonts/` | The home page pictures (pages of the example and template PDFs, as WebP) and its heading font (OFL) |
| `site/download.orna` | Every download in one place. The buttons are in `_viewer-downloads.orna` and `_orna-downloads.orna`, shared with the Viewer and home pages |
| `site/install.sh`, `site/uninstall.sh`, `site/install.ps1`, `site/uninstall.ps1` | The install commands, served as `https://ornadoc.com/install.sh` and so on. `test/install.test.mjs` tests the shell ones without a network; `.github/workflows/install.yml` runs all four for real on Linux, macOS and Windows. Wait for it to pass before publishing a change to them |
| `site/_nav.orna`, `site/_footer.orna` | Partials included on every page. Files starting with `_` are not published |

Links between pages point to `.orna` files (`/docs/data.orna`). The build turns them into relative clean links (`../data/`).

## Common changes

- **New page:** give it a `seo: url:` in its front matter. The [sitemap plugin](../plugin-sitemap) lists only pages that have one in `dist/sitemap.xml`.
- **New template:** add the `.orna` file to `site/templates/`, then a card under its category in `templates/index.orna`, a link in the index at the top of that page, and a picture of its first page: `pdftoppm -r 100 -f 1 -l 1 -png -singlefile site/templates/NAME.pdf p && convert p.png -resize 640x -gravity north -crop 640x360+0+0 +repage -quality 82 site/img/templates/NAME.webp` (`-gravity center` for a cover). `build.sh` makes its PDF and its `.orna.txt` download. Name it `report-*` unless it is a slide deck: the phone test skips decks.
- **An example or template on the home page changed:** render its page again, for example `pdftoppm -r 200 -f 1 -l 1 -png -singlefile site/examples/proposal.pdf p && convert p.png -resize 640x -quality 82 site/img/proposal-cover.webp`.
- **New orna release:** run `site/benchmark/bench.sh` again on an idle computer and update `benchmarks.orna`. Time the commands under "Word, PowerPoint and websites" on that page too: one warm-up run, then the median of 5 (Word, PowerPoint) or 10 runs.
- **Bigger benchmark documents:** `site/benchmark/make-docs.sh` writes `large.md.txt` and `huge.md.txt`. Change the script, not the files, then run the benchmark again.
- **Chart data:** `docs/sales.csv` feeds the chart on the Data & charts page and is copied as is.
