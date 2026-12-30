# Graphs of relations (Graphviz)

A paragraph containing only a link to a [Graphviz](https://graphviz.org) DOT file (`.dot`, `.gv`) is expanded there into a figure. Use it for figures with many lines, such as genealogies, relations between people or citations, which tangle in [Mermaid](mermaid.en.md). On GitHub it shows as an ordinary link.

```markdown
[Family of Nurhaci](charts/family.en.dot)
```

```dot
digraph {
  rankdir=LR
  Nurhaci -> "Hong Taiji" [label="eighth son"]
  Nurhaci -> Daishan [label="second son"]
  "Hong Taiji" -> "Shunzhi Emperor" [style=dashed]
  "Hong Taiji" [style=filled, fillcolor="#fff2cc"]
}
```

Written as above, it appears as below.

[Family of Nurhaci](charts/family.en.dot)

- The link text becomes the caption and gets a number such as "Figure 1" automatically. The naming rule and the cases that are not expanded are the same as for [CSV tables](csv-table.en.md).
- Lines and text without a set color follow the site theme. Text inside filled shapes is made black or white so it can be read.
- Write the layout method in the file, as in `layout=neato`.
- The site's fonts are used. Images added with `image` do not show.
- A file not starting with `graph` or `digraph` stays a link, and syntax errors are reported in the build log.
- The library (Viz.js, 1.3MB) is loaded from a CDN (jsDelivr) only on pages with such figures. If it fails to load, the static image drawn at build time remains.

---

[← Feature list](../README.en.md#documents)
