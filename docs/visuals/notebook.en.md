# Jupyter notebooks

A paragraph containing only a link to a notebook (`.ipynb`) expands its text, code and saved output there. On GitHub it shows as an ordinary link, and pressing it lets GitHub render the notebook.

```markdown
[Calculating expected runs of bunts](../analysis/bunt.ipynb)
```

**Code is not run.** The outputs saved in the notebook are shown as they are. Before committing, run it again from the start (Restart & Run All) and save.

- The link text becomes the caption. As this is material, no number such as "Figure 1" is added. The naming rule and the cases that are not expanded are the same as for [CSV tables](csv-table.en.md).
- Where only the result needs to show, it is better to save a [CSV](csv-table.en.md) and a [chart file](graph.en.md) and link them instead of the notebook. Sorting and viewing data work, and you can refer to them by number. Use notebooks to show the computation.

## What shows

| Output | Look |
| --- | --- |
| Text, errors | As is. Over 1,000 lines, only the beginning |
| Images (PNG, JPEG, SVG, etc.) | As is. Transparent backgrounds are white in the dark theme |
| Tables from pandas etc. | The site's table style. Hand-applied colors are dropped |
| Markdown, LaTeX | Text and math |
| Interactive output such as Plotly, Altair, widgets | The image or text saved with it. Not interactive |

- If you need an interactive chart, save it as a [Vega-Lite file or HTML page](graph.en.md) and link it. Altair can save with `chart.save('name.vl.json', format='json')`.
- Code and outputs collapsed in JupyterLab stay collapsed and open when pressed.
- Headings in notebooks do not go into the table of contents, and notebook content is not found by site search. Raw cells are not shown.
- Relative addresses in a notebook are relative to its folder. If the target file is missing, the link is removed and reported in the build log. The build is not blocked.
- Scripts and styles in notebooks are removed, so they don't run.

## Size and format

- Output images go inside the page. A notebook adding more than 5MB is reported in the build log. It grows that much with every [edition](../citation/archive.en.md).
- Only nbformat 4 (Jupyter since 2015) is read. An unreadable file stays a link and is reported in the build log.
- Expanded content prints as is.

---

[← Feature list](../README.en.md#documents)
