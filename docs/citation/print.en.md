# Printing and link previews

## Printing and PDF

Press "Print / PDF" below the title, or ⌘P (Ctrl+P on Windows), to open the browser's print dialog. To make a PDF, choose "Save as PDF" as the destination.

Printing or saving as PDF leaves out the top bar, table of contents and buttons and prints only the body in light colors. Citation information is not printed either. [Charts](../visuals/graph.en.md), [scores](../visuals/score.en.md), [structural formulas](../visuals/chemistry.en.md#structural-formulas) and [graphs](../visuals/graphviz.en.md) print as they appear on screen (or the static image made at build time, if they failed to load). [Maps](../visuals/map.en.md), [web pages](../visuals/graph.en.md), [PDFs](../visuals/media.en.md) and [3D models](../visuals/model.en.md) always print the static image of their initial view, not what the reader changed. Audio and video print only the file name. In the dark theme, only neutral colors such as text, axes and grid lines are changed for a light background; data colors are kept.

## Link previews

Pasting a document address into a messenger or social network shows the title and description as a preview. The description is up to 150 characters from the first paragraphs and lists of the document.

The picture is chosen in this order.

1. The first picture in the document (`![description](picture.png)` or `<img>`)
2. Otherwise `image` in [`configure.yaml`](../setup/configuration.en.md)
3. With neither, only the title and description appear.

```yaml
image: images/cover.png
```

- Use PNG, JPG, GIF or WebP. SVG is skipped because most services don't show it. Pictures at outside addresses, and charts, maps and tables expanded by the builder, are not used.
- A picture of about 1200 by 630 shows without being cropped.
- Messengers store a preview once they have read it, so a changed picture may not show right away.

---

[← Feature list](../README.en.md#documents)
