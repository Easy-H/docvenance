# Translated documents

Put a file with a language suffix next to a document and it can be read in that language too. The English translation of `install.md` is `install.en.md`, the Japanese one `install.ja.md`.

```
docs/
  README.md        README.en.md
  setup/install.md setup/install.en.md
```

- A document without a suffix is the original. Its language is set by [`language` in `configure.yaml`](../setup/configuration.en.md#screen-language) (`ko`, `en` or `ja`, default `ko`).
- The suffixes are `ko`, `en` and `ja`. An `a.en.md` with no original is treated as an ordinary document.
- If there is at least one translation file, a language menu appears next to the theme button at the top. It moves to the same document in the other language.
- Leaving an original out with [`exclude`](../setup/configuration.en.md#leaving-files-out-of-the-site) leaves out its translations too.
- To name a folder in the table of contents, put `README.md` and `README.en.md` in it: each H1 is the name in that language. The site name (`title`) and `footer` are shared between languages.
- Addresses of originals do not change; translations are built under `<site>/en/…`. The table of contents, search, feeds, `llms.txt` and screen text follow that language.
- Figures, tables and screen code identical to the original are not stored again under `en/`; translated pages point to the files of the original site. To show a different figure, link a file with another name (such as `photo.en.png`) from the translation.
- Search engines are told the other languages of a document with `hreflang` and the address of a page with `canonical`. A page showing the original for lack of a translation points to the original as its canonical address. Nothing to write.
- Edition numbers and [corrections and retractions](../citation/corrections.en.md) are shared between languages. A correction notice of the original also appears on its translation.
- "Compare with previous edition" and the list of changes also show documents where only the translation changed.

## Writing translations

- A link written as `b.md` or `b.en.md` leads to the document in the same language. Write `b.en.md` so that the English files also link to each other on GitHub.
- Write links to sections to match the translated headings (`b.en.md#getting-started`).
- Keeping names (`{#name}`) and citation keys the same as in the original makes translating easier. Link the same figure, table and data files as the original.

## When translations are missing

- A document without a translation shows the original on that language's site, with a notice that it is not yet available.
- If the original was committed later than the translation, the translated page says the two may differ. Even a typo fix in the original does this. Committing an updated translation clears the notice. If nothing needs changing, add or update an invisible comment such as `<!-- checked against the original: 2026-12-28 -->` in the translation and commit it.
- The build lists, per language, the documents without a translation and those whose original changed later. It does not block deployment.

---

[← Feature list](../README.en.md#documents)
