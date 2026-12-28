# Cross-references and previews

Give names to figures, tables, equations and sections, and they are numbered in document order; writing `[@name]` in the body makes a link like "Figure 1". Change the order and the numbers change with it.

`````markdown
Compare [@fig-map] and [@tbl-ops] with [@eq-re]. The data are described in [@sec-data].

![Stadium locations](map.png){#fig-map}

| Team | OPS |
| --- | --- |
| Samsung | .780 |

: OPS by team {#tbl-ops}

$$
E = mc^2
$$ (eq-re)

## Data {#sec-data}

```mermaid id=fig-flow caption="Order of data processing"
graph LR; Collect --> Clean --> Analyze
```
`````

## Where to put names

| Target | What you write | Text that appears in a reference |
| --- | --- | --- |
| Image | If `![description](image.png)` is alone in a paragraph, the bracketed text becomes the caption and also makes its name. To set it, write `{#name}` at the end | Figure 1 |
| `mermaid` | `id=name caption="description"` in the opening line. A `caption` is needed for a number | Figure 1. Chart 1 for `xychart` and `pie` |
| Markdown table | After the table, a blank line, then `: description {#name}` | Table 1 |
| A link on its own line to [CSV](../visuals/csv-table.en.md), [map](../visuals/map.en.md), [Vega-Lite, Vega, HTML](../visuals/graph.en.md), [score](../visuals/score.en.md), [SMILES](../visuals/chemistry.en.md#structural-formulas), [Graphviz](../visuals/graphviz.en.md), [3D](../visuals/model.en.md), [PDF, audio, video](../visuals/media.en.md), [notebook](../visuals/notebook.en.md) | Named from the link text without extra work. To set it, write `{#name}` at the end | Table 1 for CSV; Chart 1 for Vega-Lite, Vega, HTML; the caption for PDF, audio, video, notebook; Figure 1 for the rest |
| Equation | `$$ … $$ (name)` or ```` ```math id=name ```` | Eq. (1) |
| Section (from H2) | `{#name}` at the end of the heading. This name becomes the section's address (`#name`) | "Section title", or Section 1.2 with `number_sections: true` |

- Names use letters, digits, `_` and `-`. Referring to a missing name or something without a number, or duplicate names, fails the build. Numbering is per document.
- In Korean text the particle after a number is not changed, so after reordering, check the sentences around numbers.
- On the repository screen (GitHub), `[@name]` and `{#name}` appear literally. To show `[@name]` literally on the site too, wrap it in code (`` ` ``).

- Images without text (`![](a.png)`), images inside a sentence, list or quote, and linked images get no caption. To keep alt text but no caption, write `<img src="a.png" alt="alt text">`.

## Turning off caption numbers

Numbers are added before captions, as in "Table 1: Bunt records", "Chart 1: Trend of runs", "Figure 1: Stadium locations". Each kind is counted separately. Turn them all off, or each one, in [`configure.yaml`](../setup/configuration.en.md) and only the caption appears, as in "Bunt records".

```yaml
number_captions: false      # turn all off

number_captions:            # set each. Those not written are true
  graph: false
```

- `table` is tables, `graph` charts, `figure` figures. Equations are referred to by number only, so they can't be turned off.
- Referring with `[@name]` to something whose number is off shows its caption, such as "Stadium locations". A link written with a number, such as `[Figure 1](#stadium-locations)`, is left as is and reported in the build log.

## Referring to things in other documents

Use ordinary links. Add `#name` to the address to go to a figure, table, equation or section of that document.

```markdown
See [Figure 1](cases/jianzhou.md#fig-map) and [the data section](../sources/README.md#sec-data).
```

- If the link text ends in a number, such as `Figure 1`, `Chart 1`, `Table 2`, `Eq. (3)` or `Section 1.2`, and points to something numbered, the site shows the actual number. A wrong written number is reported in the build log. GitHub shows what you wrote, so it is better to fix it. The same holds for `[Figure 1](#fig-map)` within a document.
- Pointing to a missing document fails the build. If the document exists but `#name` doesn't, it is only reported.

## Documents that mention this page

If other documents link to this one, "Documents that mention this page" and the sections that mention it appear at the bottom automatically. The [bibliography](bibliography.en.md) list shows other documents citing the same work.

- Mentions by documents left out of the table of contents with `nav.hide` in `configure.yaml` are not counted. To turn all off, write `backlinks: false`.
- It is not printed. [Released editions](../citation/archive.en.md) hold documents that mention it within that edition.

## Previews

Hover over a link inside the repository, a footnote number or `[@name]`, or move to it with the keyboard, and what it points to appears there. Nothing extra to write. Close with Esc. A link to such a file alone in a paragraph is expanded in the body into a [table](../visuals/csv-table.en.md), [map](../visuals/map.en.md), [chart or web page](../visuals/graph.en.md), [score](../visuals/score.en.md), [structural formula](../visuals/chemistry.en.md#structural-formulas), [graph of relations](../visuals/graphviz.en.md), [3D model](../visuals/model.en.md) or [PDF, audio, video](../visuals/media.en.md).

| What the link points to | Preview |
| --- | --- |
| Document (`document.md`) | Title and first paragraph |
| A place in a document (`document.md#name`, `#name`) | That figure, table or equation. For a section, the title and first paragraph |
| CSV, TSV | The first 8 rows |
| GeoJSON, TopoJSON, KML, GPX | Map |
| Vega-Lite (`.vl.json`), Vega (`.vg.json`) | Chart |
| ABC, MusicXML | Score |
| SMILES (`.smi`) | Structural formula |
| Graphviz (`.dot`, `.gv`) | Graph of relations |
| GLB, STL, PDB | 3D model. Over 5MB, only the size |
| PDF | The first page. With `#page=` in the address, that page |
| Audio, video | Player |
| HTML | That page |
| Image | That image |
| Code, JSON, text | The first 15 lines |
| Other files (Excel, archives, notebooks, etc.), outside addresses | None |

- On touch screens, a document link goes straight to the document. For file links, footnotes and in-document references written by number, one tap opens a preview, and "Open file" or "View in the text" moves there.
- A chart expanded in the same document appears as it looks on screen now, but can't be operated. Maps, web pages, 3D models and charts of other documents appear as static images, and Mermaid diagrams of other documents can be seen only by going there.

---

[← Feature list](../README.en.md#documents)
