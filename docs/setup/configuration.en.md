# Configuration (configure.yaml)

The builder reads `configure.yaml` at the top of the document repository (if you chose a [document folder](getting-started.en.md#building-only-one-folder-as-a-site), put it there). If the file or an item is missing, defaults are used. This file is not published on the site.

```yaml
title: Expansion of the Manchu polity   # site name. Default: the H1 of README.md
home: expansion.md               # document used as the first page. Default: README.md (when set, README goes to /readme/)
version: 1.0                     # edition number. Raising it releases a new edition. None or false releases no new one (released ones stay)
metadata: CITATION.cff           # file to read authors, DOI and license from. Its version, if any, replaces the value above
authors: [Gildong Hong, Chulsoo Kim]   # authors, used in citations. Omitted if none. Wrap organization names in braces, as in "{Example Lab}"
# For detailed authors use a list: - {name: Gildong Hong, orcid: 0000-0002-1825-0097, affiliation: Example University}
# authors, doi and license not written here are read from the metadata file
doi: 10.5281/zenodo.1234567       # DOI
license: CC-BY-4.0                # a name such as CC-BY-4.0, CC0-1.0, MIT, or {name: name, url: address}
bibliography: refs.bib            # BibTeX bibliography file. Several: [a.bib, b.bib]
image: images/cover.png           # shared picture for link previews. A document with pictures uses its first one. See "Link previews"
url: https://example.com/         # site address. Default: https://<owner>.github.io/<repo>/
footer: |                         # Markdown at the bottom of every page. "Powered by outpost" appears beside it
  Example Lab, Example University · [Home](https://example.com) · Contact lab@example.com
language: ko                      # ko | en | ja. Language of the documents and screen. See "Screen language" below
theme:
  accent: "#3949ab"               # accent color (links, buttons, current position)
  accent_dark: "#8c9eff"          # accent color of the dark theme. Default: accent
  font: sans                      # sans | serif (serif body)
  content_width: 50rem            # body width
  default: auto                   # auto (device setting) | light | dark
  animation: true                 # false turns animation off
  css: style/custom.css           # CSS file added on top of the default design. See "Changing the design with CSS" below
exclude: [AGENTS.md, CLAUDE.md, drafts]   # files or folders left out of the site. See "Leaving files out of the site" below
nav:
  hide: [README.md]               # documents left out of the table of contents (pages are still made)
  folders:                        # display names of folders without a README
    cases: Cases
  order: [cases, sources]         # order of sections (folders). Default: the order of links in README.md ("Table of contents rules" in getting-started.en.md)
backlinks: true                 # false hides "Documents that mention this page" and documents citing the same literature
feedback:                       # suggestions. Without it there is no "!" button
  endpoint: https://research-site-relay.revulet.workers.dev   # intake address
  # mode: github-url            # opens GitHub's new issue page without an intake service
corrections: []                 # corrected or retracted documents. See "Corrections and retractions"
feed: true                      # false makes no Atom feed of changed documents and data
llms: true                      # false makes no llms.txt and per-document Markdown for AI tools
search_aliases: names.csv       # CSV of other spellings of the same thing, searched together. Omitted if none
csv_row_limit: 1000             # maximum rows in an expanded CSV table (excluding header). false includes all
number_captions: true             # adds "Table 1:", "Chart 1:", "Figure 1:" before captions. To set each: {table: true, graph: false, figure: true}
number_sections: false            # true numbers section headings (from H2) like 1, 1.1
```

Unknown settings or a missing document make the build warn and fail.

## Screen language

With `language: en`, screen text such as buttons, search, history, citation, editions, correction notices and figure and table numbers (Figure 1, Table 1, Chart 1) is in English. Notices in feeds, `llms.txt` and per-document Markdown are in English too. With `language: ja` the same text is in Japanese, and the body uses Japanese fonts and line breaking.

- `language` is the language your documents are written in. The builder does not translate them. To offer another language as well, add [translated documents](../writing/translation.en.md).
- If you write a number in the text of a link, the English notation (`Table 1`, `Figure 2`, `Chart 3`, `Eq. (1)`, `Section 1.2`) is replaced with the actual number. The Japanese notation is `表1`, `図2`, `グラフ3`, `式(1)`, `1.2節`.
- Build warnings and command messages are in Korean.
- With the intake service, the field names of filed issues are in Korean. `feedback.mode: github-url` writes them in English.
- Screens of already released editions stay in the language of their release.

## Leaving files out of the site

| Setting | Pages and files | Table of contents, search, feeds |
| --- | --- | --- |
| `nav.hide` | Made. Visible to anyone with the address | Left out |
| `exclude` | Not made | Left out |

- `exclude` takes paths from the document folder. A folder leaves out everything inside. Patterns such as `*` are not used.
- Naming a missing file is fine. Links to left-out files become "links not found".
- In a repository that manages editions, it applies to `/beta/` right away and to the main address from the next edition. Archived editions keep the files.
- If the repository is public, left-out files can still be seen on GitHub.

## Changing the design with CSS

For what other `theme` settings can't do, put a CSS file in the repository and name it in `theme.css`. It does not replace the default CSS but is loaded after it, so write only what you change.

```css
:root { --bg: #fffdf7; --content-width: 44rem; }

/* Write dark theme colors separately: above for an explicit choice, below for following the device setting */
:root[data-theme="dark"] { --bg: #14120e; }
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) { --bg: #14120e; }
}
```

| Variable | What it sets |
| --- | --- |
| `--bg`, `--bg-soft` | Background, and light backgrounds such as table headers and code |
| `--fg`, `--fg-soft` | Text color, and light text such as dates and descriptions |
| `--line` | Lines |
| `--accent`, `--accent-soft` | Accent color (links, buttons, current position), light accent |
| `--font-body`, `--font-mono` | Body font, code font |
| `--content-width`, `--sidebar-width`, `--toc-width` | Widths of body, left table of contents, right table of contents |

- The names and meanings of these variables are kept. Classes such as `.topbar` can be used too, but may change when the builder changes.
- Write colors with six digits, as in `#fffdf7`. They are used to change chart colors when printing from the dark theme.
- Only one file. Keep fonts and images in the repository and write paths relative to the CSS file in `url(…)`. A missing file or an outside address fails the build. Don't put them in folders starting with `_` or `.`.
- Printouts don't follow these colors; they print black on white.
- [Released editions](../citation/archive.en.md) include the CSS and fonts of that time. A CSS-only change appears from the next edition.
- It does not apply to [web pages](../visuals/graph.en.md#web-pages) placed in documents.

## Details of each item

[Authors, DOI, license](../citation/page-info.en.md), [bibliography](../writing/bibliography.en.md), [searching by other spellings](search.en.md#searching-by-other-spellings), [llms.txt](llms.en.md), [released editions and beta](../citation/archive.en.md), [corrections and retractions](../citation/corrections.en.md), [rows of CSV tables](../visuals/csv-table.en.md), [caption and section numbers](../writing/references.en.md)

---

[← Feature list](../README.en.md#documents)
