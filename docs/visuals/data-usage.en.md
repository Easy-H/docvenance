# Evidence data and sources

"Evidence data" appears automatically at the bottom of documents that use data. It shows which data is used in which tables, charts and sections, and other documents using the same data. Readers can trace from a figure back to the raw data.

- Counted: data read by expanded [tables](csv-table.en.md), [charts](graph.en.md), [maps](map.en.md), [notebooks](notebook.en.md) and [web pages](graph.en.md#web-pages), and links in text to data files. The download button of a table is not counted.
- For web pages only relative paths written literally in the file are found.
- Documents left out of the table of contents with `nav.hide` are not shown to other documents. `backlinks: false` leaves out all other documents.
- It is not printed. [Released editions](../citation/archive.en.md) hold what the documents of that edition used.
- In a PR that changes data, [the sections to reread](../setup/pull-request.en.md#sections-that-use-changed-data) are listed.

## Writing sources

Write what data was made from in `sources` of [`datapackage.json`](csv-table.en.md#column-descriptions). It is a field of the [Data Package](https://datapackage.org) standard. Only what you write is linked; files read by notebooks or scripts are not guessed.

```json
{
  "resources": [
    {"name": "population", "path": "data/population.csv", "sources": [{"title": "Tallying notebook", "path": "analysis/count.ipynb"}]},
    {"name": "count", "path": "analysis/count.ipynb", "sources": [{"path": "data/raw.csv"}, {"title": "Statistics office", "path": "https://example.com/table"}]}
  ]
}
```

With this, under `population.csv` appear the tallying notebook, then under it `raw.csv` and the statistics office.

- Write paths from the folder of `datapackage.json`; folders above (`..`) can't be written. To connect files from several folders, put it at the top of the repository.
- The one in the folder closest to the data is looked at first. You may write only `sources` without columns (`schema`).

---

[← Feature list](../README.en.md#documents)
