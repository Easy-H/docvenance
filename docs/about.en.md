# Documents made with outpost

The site you were reading was made with [outpost](https://github.com/chess-freak/outpost). outpost is a tool that turns the Markdown documents of a Git repository into a website, so that readers can check "what is this based on, and when did it change".

## What readers can check

- [The data and sources a document uses](visuals/data-usage.en.md)
- [When a document last changed, and how to cite it](citation/page-info.en.md)
- [Released editions and what changed between them](citation/archive.en.md)
- [Corrections and retractions](citation/corrections.en.md)
- [Try edition comparison on the example report](https://chess-freak.github.io/outpost/v/2026.12.7/en/example/)

What a site shows depends on the features its author uses.

## Your documents remain without outpost

**Your documents stay intact even if outpost disappears. All text remains standard Markdown, and charts and diagrams (Vega-Lite, Mermaid) are written in standard declarative formats, so you can open them in other tools at any time.**

- The text is in Markdown files in the repository. You can read them directly on GitHub.
- A Vega-Lite chart is a file of its own (`.vl.json`), and a Mermaid diagram is a `mermaid` block inside the document.
- The data of a table is a CSV file.

In other tools these things differ:

- Where a chart or table was expanded, you see a link to the file.
- [Cross-reference notation](writing/references.en.md) such as `{#name}` and `[@name]`, which assigns numbers, appears literally.
- Features the site adds, such as comparing editions, the cite button and search, are absent.

## Using it for your own documents

Start with [Getting started without code](setup/without-code.en.md) or [Adding a site to your document repository](setup/getting-started.en.md). All features are in the [user guide](guide.en.md).
