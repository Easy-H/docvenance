# llms.txt and per-document Markdown

So that AI tools such as ChatGPT and Claude can check a document's claims, evidence and citation information in turn, every deployment makes [llms.txt](https://llmstxt.org/) and per-document Markdown. There is nothing to set. Sentences from the repository are used as they are; no AI is called to summarize.

| Address | Contents |
| --- | --- |
| `<site>/llms.txt` | Site name, opening of the first document, document list, evidence data, citation information |
| `<site>/<page>/index.md` | The Markdown of that document. At the top: web address, cited edition, authors, DOI, license, corrections and retractions |

- `llms.txt` lists documents in table-of-contents order. Documents left out with `nav.hide`, and data used only by them, are not included. Retracted documents are listed separately.
- Evidence data lists the data files documents use and their [column descriptions](../visuals/csv-table.en.md#column-descriptions) (`datapackage.json`). `CITATION.cff` and [bibliography](../writing/bibliography.en.md) files are listed if they are in the document folder.
- `index.md` drops `<!-- … -->` comments, `[//]: # (…)` and front matter (`---`). Relative links are fixed to open from where they are, and document links go to the other document's `index.md`. The bibliography entries that `[@key]` in the body points to are written at the end.
- Documents and comments in the repository are visible as they are on GitHub. Don't hide content that must not be public in comments.
- If you put `llms.txt` in the repository yourself, that file is used. The deployed copy gets the edition status added and, after release, corrections and retractions. Links you wrote are not checked.
- Before a [released edition](../citation/archive.en.md) exists, it says there is no edition yet. After release, `<site>/llms.txt` points to the fixed address of the latest edition (`v/<edition>/`). From the second edition on, it also links the list of changed documents and data under "Compare with previous edition" (not added if you put `llms.txt` there yourself). Each edition has `v/<edition>/llms.txt` and `index.md`, and `/beta/` gets no `llms.txt`.
- To make none, write `llms: false` in [`configure.yaml`](configuration.en.md).

`llms.txt` is only a guide that tools read when they need it. It does not guarantee appearing in search or being cited by AI, and it does not block access.

---

[← Feature list](../README.en.md#documents)
