# Rules for adding features

Check these before adding a feature to this project. If any one is violated, the feature is not added.

## 1. Don't add what another feature already does

If it can already be done with standard Markdown, syntax GitHub supports, Mermaid, Vega-Lite or an HTML file, don't make a new feature. Being a little more convenient is not reason enough. Accepting more files of widely used declarative formats follows [rule 5](#5-accept-visualizations-as-files-in-widely-used-declarative-formats).

- Example: a timeline block (`timeline`) was made and then removed. It can be drawn with a table or Mermaid.
- Exception: an outside standard that reduces the use of this project's own syntax may be added. [Vega-Lite charts and HTML pages](../visuals/graph.en.md) were added to replace the project-only `python run` and `js run`, which were removed.

## 2. Don't make syntax that works only in this project

Documents must be readable without this builder. If new notation seems needed, look in this order.

1. Handle it automatically using the meaning of existing syntax. Instead of a block that expands a CSV into a table, an ordinary link to a CSV is expanded.
2. Accept the syntax of GitHub or widely used tools as is. Maps use GitHub's `geojson` block.
3. Make it a setting in `configure.yaml`, not something written in the document.

If none of the three works, ask the repository owner before making it.

## 3. The content must be understandable when opened on GitHub

Even a table or map seen only on the site must remain as a link or source on GitHub, so that one can tell what it is. The source must not look broken or lose content.

## 4. Compute ahead of time

Do calculations ahead with scripts in the repository and commit the result files. Documents link those files. [Notebooks](../visuals/notebook.en.md) show only saved output. The builder does not run code in documents ([how to write](../visuals/graph.en.md#calculations-are-done-ahead)).

## 5. Accept visualizations as files in widely used declarative formats

Link a file that says what to show and how (a declaration), not the steps to draw it (code). The meaning of a figure can be told from the file alone, and it can be opened with other tools if the builder changes.

- Widely used declarative formats are accepted broadly, even if no current document uses them. Where a field has an established format (ABC and MusicXML for scores, SMILES for molecules), use it.
- Settings formats that work only in a particular library are not accepted.
- A library is loaded only on pages that have its format.
- Screens that can't be declared are HTML files. First see whether Vega-Lite can do it.
- Mermaid and `geojson` blocks are drawn by GitHub too, so they may be written inside documents.

## 6. Core features work with static hosting alone

Data, explanations and correction history are kept in the Git repository. The builder checks the stored results, makes documents and indexes, and is done. Readers must be able to read, compare and cite documents with only the deployed files and a browser.

- No server that computes per request, no database, no scheduled jobs.
- The Cloudflare Worker is used only to receive opinions in [Suggestions](../operation/feedback.en.md) and create GitHub issues. Not for other features.
- New features read only files of the same site and call no external API. Large files are fetched when the reader chooses them.
- Even without an intake service, or if outside services stop, the text, tables and cited addresses must open. Libraries that draw figures may be loaded from a CDN, but if loading fails, the source or a static image must remain.

## Questions before adding

- Does it help readers understand the document, check evidence and changes, or cite it? If it only helps moving between documents, don't add it.
- Can the existing features really not do it?
- Does it create new notation to memorize?
- How does the same document look on GitHub?
- Does it work without a server or outside service?
- Is there old syntax it can replace? If so, remove it too.

Features with nothing to write in documents, such as search, backlinks and feeds, are not affected by rules 2 and 3. They follow the rest all the same, with particular attention to the first question above.

## Existing exceptions

The notation below works only in this project or appears literally on GitHub, but has been kept. Don't use it as grounds for adding new syntax.

| Notation | What it does |
| --- | --- |
| `id` of `mermaid` and `math` blocks, `caption` of `mermaid` | Gives a name and description |
| `{#name}`, `: description {#name}`, `$$ … $$ (name)`, `[@name]`, `[@citation-key]` | [Cross-references](../writing/references.en.md) and [bibliography](../writing/bibliography.en.md) |

---

[← Feature list](../README.en.md#documents)
