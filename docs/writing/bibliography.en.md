# Bibliography

Collect references in a BibTeX file, name it in `bibliography` of `configure.yaml`, and cite in the body with `[@citation-key]`. The list of cited works is added at the end of the document automatically.

| What you write | What appears |
| --- | --- |
| `[@kim2024]` | (Kim & Lee, 2024) |
| `[@kim2024, p. 45; @smith2001]` | (Kim & Lee, 2024, p. 45; Smith et al., 2001) |
| `Smith[-@smith2001] found` | Smith (2001) found |

- The list puts works in Korean or Chinese characters first, then works in the Latin alphabet. Same authors and year are split into 2024a, 2024b. If you write a `## References` heading at the end of the document, the list goes under it.
- Write Korean authors as `홍, 길동 and 김, 철수` or `홍길동 and 김철수`, and organizations in braces, as in `{World Health Organization}`.
- There is only one style (a form similar to APA for Latin-alphabet works, and 「article」『journal』 for Korean ones). Journal styles (CSL) are not supported.
- Each work in the list shows the places in this document that cite it, and places in other documents that cite it, with section names and pages. Press one to go there. A citation in a footnote goes to the footnote. They are not printed ([how to turn off](references.en.md#documents-that-mention-this-page)).
- The build fails if a citation key collides with the name of a figure or table, if a missing key is cited, or if the `.bib` has entries that can't be read.

---

[← Feature list](../README.en.md#documents)
