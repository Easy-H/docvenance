# Dates, citation, authors

## Last-updated date and history

Below the title are the last-updated date, the history (GitHub) and a link to the source. The date is that of the commit that last changed the document, including commits that only fixed typos or formatting. Changes to data files alone are not counted; their dates appear separately on [tables](../visuals/csv-table.en.md) and [charts](../visuals/graph.en.md#data-update-date). If built from a folder without git history, or with only part of it (shallow), the date and history are left out.

## Citation

Press "Cite" below the title to get a citation and BibTeX in a dialog, and copy it. Close it by clicking outside or pressing Esc. Since documents keep changing, the citation includes the address of the cited version along with the site address. On a [released edition](archive.en.md) it includes the edition number and the `<site>/v/<edition>/` address. There is no "Cite" before the first release or under `/beta/`.

### Citing a selected passage

Select text in the body and "Cite selection" appears. It shows the selected words, the citation, and an address that goes straight to that passage. There is nothing to write in the document.

- The address carries a [text fragment](https://developer.mozilla.org/en-US/docs/Web/URI/Reference/Fragment/Text_fragments) (`#:~:text=`). Browsers that support it highlight the passage; others go to the nearest section.
- In a [released edition](archive.md) the edition's address is used, so the quoted passage stays after the document changes. Without editions it is the current page's address, and an edited passage can no longer be highlighted.
- A selection that spans a footnote number or a formula is located by the text on either side.
- It does not appear where there is no "Cite" button (`/beta/`, and before the first release).

### Citing one figure or table

Hover over a figure, table or chart and "⋯" appears at the end of its caption (it is always visible on screens without a mouse). Cite, download, view data and the like are collected there; it is not printed. Press "Cite" for a citation pointing to that item. You write nothing extra.

```
Gildong Hong. “Sites in Manchuria”, Table 2 “Number of sites by period”. Manchuria Studies. updated 2026-12-27. https://…/sites/#number-of-sites-by-period (version cited: https://…/v/1.0/sites/#number-of-sites-by-period)
```

- "Address" gives an address that goes straight to that place in the cited version.
- The BibTeX is for the document. In LaTeX, add the number as in `\cite[Table 2]{key}`.
- It appears only for items with a caption and a [name](../writing/references.en.md#where-to-put-names). For `mermaid`, give `id` and `caption`.

### Citing one row of a table

In a CSV table with a primary key (`primaryKey`) in [`datapackage.json`](../visuals/csv-table.en.md#column-descriptions), hovering over a row shows "#" on the left. Press it for a citation and address pointing to that row. With the keyboard, Tab to the "#" of the table and choose a row with the up and down arrows.

```
https://…/v/1.0/population/#population-by-region-row-A01-1900
```

- The address contains the primary key values (region code and year), not the row number. The same row opens after sorting or adding rows. `-` and `~` in values are written `~1` and `~0`.
- The address of the cited version points to the row of that edition. Pages archived before edition numbers may have no row addresses.
- It does not appear if there is no primary key, or if any row in the full data has an empty or duplicate key. Cite the table then.
- Only rows shown in the table work. Rows cut off beyond `csv_row_limit` cannot be cited.
- If the address points to a missing row, no other row is opened and the reason is shown.

## Authors, DOI, license

Authors (affiliation, ORCID), DOI and license written in `configure.yaml` appear below the title, and also go into the information read by search engines and Zotero (`citation_*`, JSON-LD). If you already have a `CITATION.cff`, don't write them again; give its path in `metadata`.

### CITATION.cff

With `metadata: CITATION.cff` in `configure.yaml`, authors, DOI and license are read from [`CITATION.cff`](https://citation-file-format.github.io). The [edition number](archive.en.md) is also read from there if present. The path is relative to the document folder. GitHub's "Cite this repository" uses this file, so writing it once covers both GitHub and the site.

```yaml
cff-version: 1.2.0
message: Please use the information below to cite this work.
title: Expansion of the Manchu polity
authors:
  - family-names: Hong
    given-names: Gildong
    orcid: https://orcid.org/0000-0002-1825-0097
    affiliation: Example University
  - name: Example Lab        # an organization
doi: 10.5281/zenodo.1234567
license: CC-BY-4.0
```

- The order of precedence is the document's front matter, `configure.yaml`, then `CITATION.cff` (only the edition number `version` prefers `CITATION.cff`). Each item is decided separately, so writing only `license` in `configure.yaml` still takes authors and DOI from `CITATION.cff`.
- If the DOI or license there is for code and does not fit the documents, write the right value in `configure.yaml`, or leave it out with `doi: false`, `license: false`, `authors: []`.
- Korean and Chinese names are written family name first, as in "홍길동"; other names given name first, as in "Gildong Hong". To write them differently, use `authors` in `configure.yaml`.
- Without `doi`, the first DOI in `identifiers` is used. `title` and `preferred-citation` (a paper to cite instead) are not read.
- Wrong values are dropped and reported in the build log. The build is not blocked.

### Different values per document

Write them at the top of the document. Only the items written take precedence.

```markdown
---
authors:
  - {name: Gildong Hong, orcid: 0000-0002-1825-0097, affiliation: Example University}
doi: 10.5281/zenodo.1234567
license: CC-BY-4.0
---

# Document title
```

The front matter reads only `authors`, `doi` and `license`; other items are ignored. A wrong ORCID (including the check digit) or DOI format fails the build.

---

[← Feature list](../README.en.md#documents)
