# CSV tables

A paragraph containing only a link to a CSV file is expanded there into a table. You can sort by clicking headers, filter rows by a word and download the original. On GitHub it shows as an ordinary link.

```markdown
[Expected runs of bunts by OPS](../data/bunt-by-ops.csv)

See [Table 1](#expected-runs-of-bunts-by-ops) …
```

Written as above, it appears as below. The values are made up for illustration.

[Expected runs of bunts by OPS](../data/bunt-by-ops.csv)

- The link text becomes the caption and gets a number such as "Table 1" automatically. The name is the link text converted by the same rule as heading anchors (lowercased, punctuation removed, spaces to `-`). If the name already exists, `-1` is added. To keep a name when the link text changes, write [`{#name}`](../writing/references.en.md) at the end.
- With text before or after (`Source: [Bunt records](…)`), two or more links, or inside a list or quote, it is not expanded and only a [preview](../writing/references.en.md#previews) appears.
- `.tsv` is split by tabs. UTF-8 and CP949 (Korean Excel) are read. An unreadable file stays a link and is reported in the build log.
- Only up to 1,000 rows are put on the page, and it says so if there are more (also in print). Sorting and filtering work within these, and filtering notes "searched only the first 1,000 rows". All rows are in the downloadable original.
- Change the number of rows with `csv_row_limit` in [`configure.yaml`](../setup/configuration.en.md). `false` includes all. It applies to all CSV tables of the site; a large value enlarges pages, printouts and [released editions](../citation/archive.en.md).
- The "⋯" next to a table caption shows the date of the commit that last changed the CSV file, as in "Data updated 2026-12-20". The "last updated" under the title is the date of the document, so changing only data does not change it. Press the date to go to the change history on GitHub. It does not appear without git history or with only part of it.
- Table contents are not included in site search.

## Viewing changed values

After [releasing editions](../citation/archive.en.md) twice or more, pressing the date shows the values changed since the previous edition instead of GitHub. Changed cells show before and after side by side; added and removed rows are shown whole. [Charts](graph.en.md) work the same way.

- With a primary key (`primaryKey`) in [`datapackage.json`](#column-descriptions), rows are matched by those columns. Write it if a frequently changing column, such as a rank, is leftmost. It also applies to history from before you wrote the key; rows with empty or duplicate keys show as added and removed rows.
- Without one, rows are matched by a column with unique values. Columns are tried from the left, and if one is not enough, several left columns together, such as "year, league". If rows can't be matched, a changed row shows as removed and added. Putting a unique name or number in the leftmost column makes it accurate.
- Merely reordering rows, or writing `1` as `1.0`, is not a change.
- Up to 100 changed values and 100 added or removed rows are shown. Files over 2MB are not compared. The rest goes to the GitHub history.
- CSV, TSV and JSON of the form `[{"name": value}, …]` are compared.
- **Deleted old values are published too.** They remain in released editions and their comparisons.

## Column descriptions

Write the meaning and units of columns, and "Columns" appears in the "⋯" next to a table caption; press it to expand below the table. It also attaches to [charts](graph.en.md) that read the data. Hovering over a header shows the meaning, and printing with it expanded includes it. It uses [Data Package](https://datapackage.org), an open standard for describing data, so other tools can read it too.

Put `datapackage.json` in the folder of the data or above it. Write file paths from the folder of `datapackage.json`.

```json
{
  "resources": [{
    "name": "teams",
    "path": "teams.csv",
    "schema": {
      "fields": [
        {"name": "team", "type": "string", "description": "Name at the end of the season"},
        {"name": "win_rate", "type": "number", "description": "Wins ÷ (wins + losses). Ties excluded", "constraints": {"minimum": 0, "maximum": 1}}
      ],
      "primaryKey": ["team"],
      "missingValues": ["", "NA"]
    }
  }]
}
```

- At least one column with `title` or `description` is needed for it to appear. Data type, range and allowed values (`enum`, `categories`) are shown too. The standard has no place for units, so write them in `description`.
- `schema` may also be the path of another JSON file listing the columns. Columns are found by name, not order.
- Descriptions are included in site search. When you edit a description, it goes into the frozen copy of the document with that table from the next [edition](../citation/archive.en.md).

### Value checks

CSV, TSV and JSON (of the `[{"name": value}, …]` form) listed in `datapackage.json` are checked on every build, even if no document links to them. Mismatches are reported in the build log and do not stop the build.

```
Notice: data/teams.csv: column "win_rate": 1 value greater than 1 (row 14: 5.49)
```

- Checked: missing or unlisted columns, data types, `required`, `unique`, `minimum`, `maximum`, `exclusiveMinimum`, `exclusiveMaximum`, `enum`, `pattern`, `minLength`, `maxLength`, `categories`, `primaryKey`, `uniqueKeys`, [`foreignKeys`](#columns-that-point-to-other-data).
- Not checked: custom date formats (`"format": "%d/%m/%Y"`), string formats such as `email`, lists and coordinates, CSV separated by characters other than commas, files over 20MB.
- Row numbers count the header as row 1. Empty lines are not counted. In JSON the first item is row 1.

The notice above is shown here in English for reading; build messages are printed in Korean.

### Columns that point to other data

Check whether values of one dataset exist in another, such as whether all region codes of a population table are in the region list. Give the target data a `name`, and write `foreignKeys` in the `schema` of the pointing side.

```json
{
  "resources": [
    {"name": "regions", "path": "regions.csv", "schema": {"fields": [{"name": "code"}, {"name": "name"}]}},
    {
      "name": "population",
      "path": "population.csv",
      "schema": {
        "fields": [{"name": "region"}, {"name": "year", "type": "year"}, {"name": "population", "type": "integer"}],
        "foreignKeys": [{"fields": ["region"], "reference": {"resource": "regions", "fields": ["code"]}}]
      }
    }
  ]
}
```

```
Notice: data/population.csv: "region": 1 value not in "code" of data/regions.csv (row 3: A09)
```

- With several columns, the combination of values must exist as a whole. Rows with any empty cell are not checked.
- Without `resource`, the same dataset is searched. Use this for a column holding the code of a parent region.
- If the target data or column is missing or unreadable, it reports that it could not check, with the reason. This does not mean the values are wrong.

---

[← Feature list](../README.en.md#documents)
