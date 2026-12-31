# User guide

How to write documents and run a site. To change the builder or run it yourself, see [Development](development/README.en.md).

## Getting started

If you don't work with code, follow [Getting started without code](setup/without-code.en.md). A browser is enough to start.

If this is your first time, read [Adding a site to your document repository](setup/getting-started.en.md). Add one `site.yml` and turn on GitHub Pages.

Running `npx github:chess-freak/outpost#v2 init` creates the files you need.

You can also view the site on your own computer before deploying. Run this in the document repository folder ([details](setup/preview.en.md)).

```sh
npx github:chess-freak/outpost#v2 preview
```

## Setup and configuration

| Document | Contents |
| --- | --- |
| [Getting started without code](setup/without-code.en.md) | Create a site on the GitHub web page, then write with GitHub Desktop and VS Code |
| [Adding a site to your document repository](setup/getting-started.en.md) | `site.yml`, workflow inputs, table of contents rules |
| [Configuration (configure.yaml)](setup/configuration.en.md) | Site name, first page, colors and fonts, CSS, order of the table of contents |
| [Previewing on your computer](setup/preview.en.md) | Write while viewing a site that reloads on every save |
| [Checking pull requests](setup/pull-request.en.md) | Check the build without deploying before merging, and get a preview |
| [Search](setup/search.en.md) | Search by section, highlighting, keyboard control |
| [Sitemap and feeds](setup/feed.en.md) | `sitemap.xml` and an Atom feed of changed documents |

## Writing

| Document | Contents |
| --- | --- |
| [Math, footnotes, tables, alerts, checklists](writing/writing.en.md) | LaTeX math, footnotes, table sorting, `> [!NOTE]`, `- [x]` |
| [Cross-references and previews](writing/references.en.md) | Figure, table, equation and section numbers, `[@name]`, references to other documents, documents that mention this page, previews of linked documents and files |
| [Bibliography](writing/bibliography.en.md) | BibTeX, `[@citation-key]`, reference list |
| [Comparing claims and evidence](writing/claims.en.md) | A table of the claims of each source and the judgment of your study |
| [Translated documents](writing/translation.en.md) | `a.en.md` as the translation of `a.md`, the language menu, missing and outdated translations |

## Figures and data

Keep a declarative file in the repository and link to it from a document: it expands in place. Except for audio and video, the build also makes a static image for printing and for when scripts are off.

| What to show | Format | What to write in the document |
| --- | --- | --- |
| [Table](visuals/csv-table.en.md) | CSV (`.csv`). Sorting, filtering and download are added, and column descriptions from `datapackage.json` are shown | A link on its own line |
| [Chart](visuals/graph.en.md) | [Vega-Lite](https://vega.github.io/vega-lite/) (`.vl.json`), Vega (`.vg.json`) | A link on its own line |
| [Score](visuals/score.en.md) | ABC (`.abc`), MusicXML (`.musicxml`, `.mxl`) | A link on its own line |
| [Chemical formula](visuals/chemistry.en.md) | mhchem | `\ce{…}` inside math |
| [Molecular structure](visuals/chemistry.en.md#structural-formulas) | SMILES (`.smi`) | A link on its own line |
| [Graph of relations](visuals/graphviz.en.md) | Graphviz (`.dot`, `.gv`) | A link on its own line |
| [3D models and molecules in 3D](visuals/model.en.md) | glTF (`.glb`), STL (`.stl`), PDB (`.pdb`) | A link on its own line |
| [Jupyter notebook](visuals/notebook.en.md) | `.ipynb`. Saved outputs are shown; nothing is run | A link on its own line |
| [PDF, audio, video](visuals/media.en.md) | `.pdf`, `.mp3`, `.mp4` and others | A link on its own line |
| [Map](visuals/map.en.md) | GeoJSON (`.geojson`), TopoJSON, KML, GPX | A link on its own line, or a `geojson` block |
| [Flowcharts and simple charts](visuals/mermaid.en.md) | [Mermaid](https://mermaid.js.org) | A `mermaid` block |
| [Screens that can't be declared](visuals/graph.en.md#web-pages) | HTML (`.html`) | A link on its own line |

Documents that use data get a [sources and provenance](visuals/data-usage.en.md) section at the bottom.

## Citation and editions

| Document | Contents |
| --- | --- |
| [Dates, citation, authors](citation/page-info.en.md) | The "Cite" button, authors, ORCID, DOI, license, `CITATION.cff` read through `metadata` |
| [Released editions and beta](citation/archive.en.md) | Freeze an edition with `version` and compare it with the previous one |
| [For AI tools](setup/llms.en.md) | Automatic `llms.txt` and per-document Markdown |
| [Corrections and retractions](citation/corrections.en.md) | Announce corrected or withdrawn results on the document and on a summary page |
| [Versions and data bundles](citation/release.en.md) | Push a tag to attach a data ZIP to a GitHub Release, get a DOI from Zenodo |
| [Printing and link previews](citation/print.en.md) | The "Print / PDF" button, how a saved PDF looks, messenger previews |

## Suggestions and operation

| Document | Contents |
| --- | --- |
| [Suggestions](operation/feedback.en.md) | How a suggestion becomes an issue, contact details, abuse prevention |
| [Connect the intake service ↗](https://github.com/apps/research-site-relay) | Goes to the GitHub App page. Press "Install" and choose the repository that receives suggestions. The other two steps are in [Suggestions](operation/feedback.en.md#connecting-the-intake-service) |
| [Checking external links](operation/link-check.en.md) | Find broken addresses on other sites when you need to |
