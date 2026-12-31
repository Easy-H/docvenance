# outpost

[한국어](README.md) · [日本語](README.ja.md)

<p>
  <a href="https://chess-freak.github.io/outpost/en/"><img src="docs/images/screenshot.en.png" width="76.04%" alt="First page of the user guide on a desktop: document list on the left; text with last-updated date, history and cite button in the middle; table of contents of the page on the right"></a>
  <a href="https://chess-freak.github.io/outpost/en/"><img src="docs/images/screenshot-mobile.en.png" width="21.96%" alt="The same page on a phone: the document list opens from the menu button at the top and the text fills the width"></a>
</p>

**Write documents in Markdown and get a static site where readers can check the sources and see what changed between editions.** The site shows the data and sources a document uses, values that changed, corrections and retractions, and released editions that can be cited. It suits writing where "what is this based on, and when did it change" matters: research notes, reports, policy and specification documents.

**[See what an edition comparison looks like](https://chess-freak.github.io/outpost/v/2026.12.7/en/example/)**: compare a report whose corrected numbers changed its conclusion.

It turns the Markdown documents of a repository into a website, and files suggestions received on the site as GitHub issues in that repository. The document repository holds only the documents and one short caller workflow.

**Figures are declared, not programmed.** Keep a file in the repository that says what to show and how, and just link to it from a document. The builder expands the figure in place. Charts use declarative formats such as Vega-Lite, and flowcharts use Mermaid.

**Your documents stay intact even if outpost disappears.** All text remains standard Markdown, and charts and diagrams (Vega-Lite, Mermaid) are written in standard declarative formats, so you can open them in other tools at any time. [What changes without the builder](docs/about.en.md#your-documents-remain-without-outpost)

**[User guide](https://chess-freak.github.io/outpost/en/)** — the `docs/` folder of this repository built with outpost. On GitHub, start from the [table of contents](docs/guide.en.md).

## Getting started

If you don't work with code, follow [Getting started without code](docs/setup/without-code.en.md). A browser is enough to start.

If this is your first time, read [Adding a site to your document repository](docs/setup/getting-started.en.md). Add one `site.yml` and turn on GitHub Pages.

Running `npx github:chess-freak/outpost#v2 init` creates the files you need.

You can also view the site on your own computer before deploying. Run this in the document repository folder ([details](docs/setup/preview.en.md)).

```sh
npx github:chess-freak/outpost#v2 preview
```

## Development

```
.github/workflows/build.yml  Reusable workflow. When a document repository calls it, it builds the site and publishes it to that repository's GitHub Pages
site/                        Site builder (commands in cli.js, modules in folders by role, template.html, assets/). Automatic table of contents, search, the "!" suggestion button at the bottom right
relay/                       Intake service (Cloudflare Worker). Receives the form and creates an issue
docs/                        Documentation by feature
  setup/                     Setup and configuration
  writing/                   Writing
  visuals/                   Figures and data
  citation/                  Citation and editions
  operation/                 Suggestions and operation
  development/               Development and self-hosting
tests/                       Builder tests
```

- [Local checks and builder layout](docs/development/builder.en.md): checking changes to the builder, tests, builder and design files
- [Rules for adding features](docs/development/principles.en.md): what to check before adding a feature
- [Version management](docs/development/versioning.en.md): version numbers, release steps, editions of the manual site

## License

[MIT](LICENSE). It does not apply to documents and data made with this builder. Set the license of your documents separately in [`configure.yaml`](docs/citation/page-info.en.md).

The coastlines behind maps (`site/assets/land.json`) are public-domain [Natural Earth](https://www.naturalearthdata.com) 1:50m data.
