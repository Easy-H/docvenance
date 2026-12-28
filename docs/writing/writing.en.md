# Math, footnotes, tables, alerts, checklists

`markdown-it-py` follows CommonMark like GitHub, so sublists indented by 2 spaces, tables and `\~` appear as on the repository screen.

## Math

Math (LaTeX) takes the same syntax as GitHub: `$...$` inline, `$$...$$` on its own line, or a ```` ```math ```` code block. [KaTeX](https://katex.org) draws it in the browser, and KaTeX (jsDelivr CDN, pinned version and integrity hash) is loaded only on pages with math. A `$` attached to a number, as in `$5`, is not math. Write chemical formulas as [`\ce{…}`](../visuals/chemistry.en.md). To write `$` literally in a sentence, use `\$`.

````markdown
The area of a circle is $A = \pi r^2$.

$$
\bar{x} = \frac{1}{n} \sum_{i=1}^{n} x_i
$$
````

Written as above, it appears as below.

The area of a circle is $A = \pi r^2$.

$$
\bar{x} = \frac{1}{n} \sum_{i=1}^{n} x_i
$$

## Footnotes

Footnotes use the same syntax as GitHub. Put `[^name]` in the body and write `[^name]: content` anywhere in the document; numbers follow the order of appearance and the content gathers at the end. Links work inside the content. A footnote without content makes the build warn and fail. To show `[^name]` literally, wrap it in code (`` ` ``).

````markdown
The first record is from 1616.[^record]

[^record]: An example footnote.
````

Written as above, it appears as below.

The first record is from 1616.[^record]

[^record]: An example footnote.

## Alerts

Same syntax as GitHub. Write only the kind on the first line of a quote to get a colored, labeled box.

```markdown
> [!NOTE]
> Dates are in the lunar calendar.
```

Written as above, it appears as below.

> [!NOTE]
> Dates are in the lunar calendar.

There are five kinds: `NOTE`, `TIP`, `IMPORTANT`, `WARNING`, `CAUTION`. As on GitHub, those inside lists or other quotes, those without content and other kinds appear as ordinary quotes.

## Checklists

Start a list item with `- [ ]` or `- [x]` to get a checkbox. Readers can't click to change it; edit the source.

````markdown
- [x] Collect data
- [ ] Check values
````

Written as above, it appears as below.

- [x] Collect data
- [ ] Check values

## Sorting tables

Sort tables in the body by clicking headers. Each click goes ascending → descending → original order. If all values of a column start with a number (`0.193`, `−0.267`, `9.65 (name)`), they are compared as numbers, otherwise in Korean collation order, with empty cells last. There is nothing to set.

````markdown
| Year | Value |
| --- | ---: |
| 1900 | 120 |
| 1910 | 150 |
| 1920 | 98 |
````

Written as above, it appears as below.

| Year | Value |
| --- | ---: |
| 1900 | 120 |
| 1910 | 150 |
| 1920 | 98 |

---

[← Feature list](../README.en.md#documents)
