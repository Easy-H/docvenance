# Charts and web pages

Write charts as files in [Vega-Lite](https://vega.github.io/vega-lite/), a declarative visualization grammar. Instead of drawing code, you only write which data goes on which axis and color. Screens that can't be declared use HTML files. Either way, a paragraph containing only a link to the file is expanded there. On GitHub it shows as an ordinary link.

```markdown
[Runs per game](charts/runs.vl.json)

[Try changing the threshold](charts/threshold.html)

In [Chart 1](#runs-per-game) …
```

The link text becomes the caption and gets a number such as "Chart 1" automatically. The naming rule and the cases that are not expanded are the same as for [CSV tables](csv-table.en.md).

## Vega-Lite charts

End the file name with `.vl.json`. Write data as a path relative to the chart file.

```json
{
  "$schema": "https://vega.github.io/schema/vega-lite/v6.json",
  "data": {"url": "../data/runs.csv"},
  "mark": {"type": "line", "point": true, "tooltip": true},
  "encoding": {
    "x": {"field": "연도", "type": "ordinal"},
    "y": {"field": "득점", "type": "quantitative"},
    "color": {"field": "리그"}
  }
}
```

Written as above, it appears as below. The values are made up for illustration. The column names of this example data are Korean: 연도 (year), 득점 (runs), 리그 (league).

[Runs per game](charts/runs.vl.json)

- Text, axes, series colors and fonts match the site theme. If the chart file writes `config` or colors, those are followed.
- Without `width`, it fits the body width. For side-by-side charts (`hconcat` and others) or ones split by value (`facet`), write the width yourself.
- Make sliders, selection and zoom with Vega-Lite's [`params`](https://vega.github.io/vega-lite/docs/parameter.html).
- CSV must be UTF-8. A missing data file fails the build. Broken JSON or non-Vega-Lite stays a link and is reported in the build log.
- Vega-Lite is loaded from a CDN (jsDelivr) only on pages with charts. If it fails to load, the static image drawn at build time remains.

### Data update date

The "⋯" next to a chart caption shows "Data updated 2026-12-20". It is the date the data files the chart reads last changed, not the chart file. With several files it is the latest; if values are written directly in the chart file, it is the chart file's date. It does not appear for charts reading data outside the repository. On a released edition, press the date to see [values changed](csv-table.en.md#viewing-changed-values) since the previous edition. The rest is the same as for [CSV tables](csv-table.en.md).

### Column descriptions

If the columns of the data a chart reads are described in `datapackage.json`, "Columns" appears in the "⋯" next to the caption ([how to write](csv-table.en.md#column-descriptions)).

### Viewing the data

Press "View data" in the "⋯" next to a chart caption to expand the data the chart file reads as a table. Nothing extra to write. Readers can check values, sort or filter, and download data files.

- Shows CSV, TSV and JSON pointed to by `url` in the chart file and values written directly in `values`. With several, all are shown in turn. Non-tables, such as the TopoJSON of maps, are not shown.
- The table is the data before computation. If the chart filters or computes with `transform`, `aggregate` and the like, a note above the table says so.
- As with [CSV tables](csv-table.en.md), only up to `csv_row_limit` rows are shown. Printing with it expanded includes the table.
- [Archived editions](../citation/archive.en.md) from before this feature have no button.

### Vega

Write charts that Vega-Lite can't in the more detailed [Vega](https://vega.github.io/vega/) and end the file name with `.vg.json`. Colors and fonts match the site just the same. Width is not fitted automatically, so write `width`.

### Turning series on and off by clicking the legend

When a reader presses an item of the legend, that series disappears; pressing again brings it back.

```json
{
  "$schema": "https://vega.github.io/schema/vega-lite/v6.json",
  "data": {"url": "../data/runs.csv"},
  "params": [{
    "name": "shown",
    "select": {"type": "point", "fields": ["리그"], "toggle": "true", "clear": false},
    "bind": {"legend": "click[event.item && event.item.datum && (event.item.datum.value == 'MLB' || event.item.datum.value == 'KBO')]"},
    "value": [{"리그": "MLB"}, {"리그": "KBO"}]
  }],
  "transform": [{"filter": {"param": "shown", "empty": false}}],
  "mark": "line",
  "encoding": {
    "x": {"field": "연도", "type": "quantitative", "scale": {"domain": [1982, 2025]}, "axis": {"format": "d"}},
    "y": {"field": "득점", "type": "quantitative", "scale": {"domain": [0, 6]}},
    "color": {"field": "리그", "scale": {"domain": ["MLB", "KBO"]}}
  }
}
```

Written as above, it appears as below. The values are made up for illustration.

[Runs per game, with a clickable legend](charts/runs-legend.vl.json)

- List in `value` all items shown at first, and the same items in the condition of `bind`. Shortening to `"bind": "legend"` flips the last pressed item even when you press elsewhere on the chart.
- Write the `domain` of colors and axes. Without it, turned-off items vanish from the legend and can't be turned back on, and the axes move.
- With `layer`, write `params` in the layer where the legend first appears, and `filter` in every layer to be toggled.
- Changing the theme redraws the chart, so it returns to the initial all-on state.

### Showing uncertainty

For errors or estimate ranges, compute lower and upper bounds ahead, put them in the data as columns, and draw them as bars or bands.

```csv
연도,추정,하한,상한
1900,120,100,150
1910,150,135,170
```

```json
{
  "$schema": "https://vega.github.io/schema/vega-lite/v6.json",
  "data": {"url": "../data/estimate.csv"},
  "encoding": {"x": {"field": "연도", "type": "ordinal"}},
  "layer": [
    {
      "mark": {"type": "errorbar", "ticks": {"size": 12}},
      "encoding": {
        "y": {"field": "하한", "type": "quantitative", "scale": {"zero": false}, "title": "Population (10,000s); bars show the range across sources"},
        "y2": {"field": "상한"}
      }
    },
    {
      "mark": {"type": "point", "filled": true, "tooltip": {"content": "data"}},
      "encoding": {"y": {"field": "추정", "type": "quantitative"}}
    }
  ]
}
```

Written as above, it appears as below. The values are made up for illustration. The columns are 연도 (year), 추정 (estimate), 하한 (lower), 상한 (upper).

[Estimated population and range](charts/estimate.vl.json)

- Always say in the axis title or caption what the bars are. The minimum and maximum of differing values in sources, a 95% confidence interval and a standard error mean different things. Don't call a range gathered from a few publications a confidence interval.
- For continuous estimates, change `errorbar` to `errorband` and drop `ticks`.
- If you give `errorbar` raw data and write `extent`, Vega-Lite computes the range. Computing it [ahead](#calculations-are-done-ahead) is recommended, so that the method is recorded.
- Don't show it by color intensity alone. Also expand the same data as a [table](csv-table.en.md), or let readers check the bounds with ["View data"](#viewing-the-data).

## Web pages

[Try changing the threshold](charts/threshold.html)

The above is one line, `[Try changing the threshold](charts/threshold.html)`. The values are made up for illustration.

Any complete HTML file that opens in a browser as is will do. There are no functions specific to this project. Read data relative to the HTML file, as in `fetch('../data/runs.csv')`.

- The frame height follows the content. If the page is sized to the screen (`100vh`), it is 480px.
- To match the dark theme, add `<meta name="color-scheme" content="light dark">` and split colors with `@media (prefers-color-scheme: dark)`. Without it, the background is white. Changing the theme does not reopen the page, so values the reader changed remain.
- To remove the page margin and align with the body, write `body { margin: 0 }`.
- Errors on the page during the build are reported in the build log.

## Calculations are done ahead

The builder does not run code in documents. Do calculations ahead with scripts in the repository, commit the result files and link them in documents.

```python
# analysis/runs.py: after running, commit data/runs.csv too
import pandas as pd

d = pd.read_csv('data/games.csv')
d.groupby(['연도', '리그'], as_index=False)['득점'].mean().to_csv('data/runs.csv', index=False)
```

| Result | File to store | What to write in the document |
| --- | --- | --- |
| Table | `.csv` | [CSV link](csv-table.en.md) |
| Chart | `.csv` and a `.vl.json` that reads it | Link to the chart file |
| Interactive screen | `.html` | Link to the page |
| Computation steps | `.ipynb` | [Notebook link](notebook.en.md) |
| Figure drawn with matplotlib etc. | `.svg`, `.png` | `![description](figure.svg)`. Colors don't follow the theme |

- To redraw a chart, you only need to remake the data file.
- Write in the document which script made the result, so readers can recompute it.
- Writing the former `python run`, `js run` or `js static` blocks fails the build. For code that is not run, write only the language name, as in ```` ```python ````.

## Printing and earlier editions

- Charts print as they appear on screen. Web pages print the static image of the initial screen instead of values the reader changed.
- [Released editions](../citation/archive.en.md) also hold the data, scripts and images charts and web pages use. Only relative paths written literally in files are found, so paths built by code can't be kept.

---

[← Feature list](../README.en.md#documents)
