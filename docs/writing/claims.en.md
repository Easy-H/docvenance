# Comparing claims and evidence

When different works record the same event or figure differently, show in one table what differs and which side your study takes and why. It is not a separate feature: write [citations](bibliography.en.md) and links in a Markdown table.

```markdown
| Claim | Evidence | Difference | Judgment of this study |
| --- | --- | --- | --- |
| Founded in 1616 | [@lee, p. 12] | Counts the year of enthronement | Accepted. [Why](#founding-year) |
| Founded in 1618 | [@kim, p. 40] | Counts the year war was declared | Not accepted |
| Founded in 1615 | [Population table](data/population.csv) | Counts the year institutions were in place | Judgment deferred |

## Founding year

The record of [@lee] is contemporary and …
```

- Write one claim per row. If there are several pieces of evidence, continue them in the same cell.
- Keep the claims you did not choose, and if you can't decide, say so.
- If the reason is long, make a separate section and link to it. Readers can see it right away with [previews](references.en.md#previews).
- Where a work is accepted and where it is refuted can be followed from "Cited here" in the [bibliography](bibliography.en.md).
- With many rows, keep them in a CSV and expand it as a [table](../visuals/csv-table.en.md). It can be sorted and filtered, but `[@citation-key]` inside a CSV is not turned into a citation.

---

[← Feature list](../README.en.md#documents)
