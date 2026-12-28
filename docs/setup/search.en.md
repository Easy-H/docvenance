# Search

Type a word in the search box at the top to find the sections containing it. There is nothing to set. Press `/` to go to the box.

- With space-separated words, only documents containing all of them appear. Up to three sections per document are shown; if the words are scattered over sections, the best-matching one is shown.
- Press a result to go to the section, with the found words highlighted in the body. If they are only inside a collapsed "Show code", it is opened. Esc clears the highlighting.
- Choose results with `↑` and `↓` and open with Enter. Pressing Enter without choosing opens the first.
- Highlighting works only in browsers that support the CSS Custom Highlight API. Otherwise you are only taken to the section.
- [Other spellings](#searching-by-other-spellings), if listed, are searched too.
- Documents left out of the table of contents with [`nav.hide`](configuration.en.md) are not searched. They still open by address.
- Footnotes are searched. Contents of [CSV tables](../visuals/csv-table.en.md) and [notebooks](../visuals/notebook.en.md) are not. A released edition, `/beta/` and `/v/<edition>/` each search only within themselves.

## Searching by other spellings

If names of people, places or terms are spelled differently in different documents, list them in a CSV and name that file in `search_aliases` of [`configure.yaml`](configuration.en.md).

```yaml
search_aliases: data/names.csv
```

```csv
id,main spelling,other spelling,other spelling 2
shenyang,Shenyang,Mukden,瀋陽
nurhaci,Nurhaci,努爾哈赤,
```

The first column identifies the thing, the second is the main spelling, and the rest are other spellings. The first row is column names. Several rows with the same identifier are merged.

- Searching "Mukden" lists sections written "Mukden" first, then those written "Shenyang" and "瀋陽". Results show the spelling actually used in the text. The text is not changed.
- If one spelling stands for several things, as with people of the same name, an item to choose one appears. Until you choose, only what you typed is searched.
- A spelling must match as a whole. One listed as "Mukden" is not used when searching "Mukden City".
- Spellings in this file are published on the site.

---

[← Feature list](../README.en.md#documents)
