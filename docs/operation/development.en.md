# Local checks and builder layout

Before adding a feature, check the [rules for adding features](principles.en.md).

## Checking locally

You need Node.js 22 or later and Chrome.

```sh
npm install

# View the documents of a document repository. Editing not only the documents but also site/ in this repository rebuilds and reloads
node site/cli.js preview ../manchurian-expansion

# Build exactly like the deployed site, static images included (without --endpoint, no suggestion button)
node site/cli.js build ../manchurian-expansion --endpoint https://research-site-relay.revulet.workers.dev

# Intake service (returns what it would create in the response instead of creating an issue)
cd relay
npm install
npm run dev   # http://localhost:8787
```

After running `npm link` once, you can call the builder you are editing as `outpost` from any folder. Commands and options are in [Previewing on your computer](../setup/preview.en.md).

## Tests

```sh
npm test                                              # takes 4–5 minutes
node --test tests/build.test.js                       # one file
node --test --test-name-pattern=검색 tests/*.test.js   # only those with 검색 (search) in the name
```

- The tests build a site from the example documents in `tests/_docs/` and check it. When you add a feature, add example documents and tests too.

| File | What it checks |
| --- | --- |
| `build.test.js` | Built files and commands |
| `embeds.test.js` | Expanded files and static images |
| `browser.test.js`, `browser-embeds.test.js` | Screen behavior in Chrome |
| `editions.test.js`, `diff.test.js`, `archive.test.js`, `store.test.js` | Releasing editions and beta, files shared between editions, site size, storing in Releases |
| `datadict.test.js`, `usage.test.js`, `data-feed.test.js`, `bundle.test.js` | Data checks, where data is used, data feed, data bundle |
| `corrections.test.js`, `rows.test.js`, `aliases.test.js` | Corrections and retractions, citing table rows, searching by other spellings |
| `language.test.js`, `translations.test.js` | Screen language, translated documents |
| `static.test.js` | Working without the intake service or outside services, cited editions remaining |
| `preview.test.js` | Preview |
| `llms.test.js`, `notebook.test.js`, `datadiff.test.js` | `llms.txt` and per-document Markdown, Jupyter notebooks, changed values in data |
| `feedback.test.js`, `report.test.js` | How suggestions are received, the text that reports what to fix, and `init` |

- They also run in GitHub Actions when you push to `main` or open a PR. Only what the changed files need is run.

| Changed | Tests (`test.yml`) | Build check (`build-check.yml`) |
| --- | --- | --- |
| `site/`, `package.json`, `build.yml` | Run | Run |
| `tests/` | Run | |
| `release.yml`, `docs/`, top-level `*.md` | | Run |
| Anything else (`relay/`, images, etc.) | | |

- "Build check" (빌드 확인) runs the `build.yml` and `release.yml` that document repositories call, against this repository's documents, without deploying. You can run either by hand, as in `gh workflow run 테스트 --ref <branch>` (테스트 is the name of the test workflow).
- Outside addresses are blocked during tests, but tests that load libraries such as KaTeX, Vega, PDF and 3D use the internet. If only those fail, a CDN may be briefly down.
- Merging to `main` does not reach document repositories right away. By default they use the builder at the `v2` tag ([Releasing](#releasing)). Repositories that chose `main` ([Using the beta builder](../setup/getting-started.en.md#using-the-beta-builder)) get it right away.

## Releasing

The workflow of a document repository calls `build.yml@v2`, and the builder is also fetched from `v2` by default (`site_ref`). Moving the `v2` tag makes those repositories use the new builder from their next deployment.

For every release, add a version tag that never moves and move `v2` to the same commit. Version tags are numbered by date (`v2026.12`, then `v2026.12.2` and so on within the same month). The 2 in `v2` means that settings and addresses stay compatible.

When a version is stable and you release it, raise the manual's edition with it.

1. Check that "테스트" (tests) and "빌드 확인" (build check) passed on `main`.
2. Raise `version` in `docs/configure.yaml` and merge to `main`. This releases a new edition of the manual ([Editions of the manual site](#editions-of-the-manual-site)).
3. Once the checks on the merged commit pass, add the version tag and move `v2`.

For changes that do not warrant an edition, such as an urgent bug fix, skip step 2 and only tag.

```sh
git fetch origin
gh run list --branch main --limit 5   # check that the last "테스트" (tests) and "빌드 확인" (build check) passed
git tag v2026.12.5 origin/main            # the new version. Never move an existing version tag
git tag -f v2 origin/main
git push origin refs/tags/v2026.12.5
git push -f origin refs/tags/v2
```

- Until the tag is moved, fixes do not reach users. After fixing a bug, merge and then move the tag too.
- To roll back, point `v2` at the previous version tag, as in `git tag -f v2 v2026.12.4`, and push `v2` again.
- If settings or addresses change incompatibly, leave `v2` and make a new tag (`v3`). Then also update the `site_ref` defaults of `build.yml` and `release.yml`, `site/init.js`, and `@v2` and `#v2` in the documents and `site/cli.js`.

### Editions of the manual site

The manual site (`docs/`) releases editions too. Raising `version` in `docs/configure.yaml` and merging to `main` creates an `edition/<edition>` tag and a Release titled "<edition> 판". It is an archived copy of the manual. It is raised when the builder is released ([Releasing](#releasing)), but releasing an edition does not release the builder. The builder's version is a tag such as `v2026.12.4`.

- The edition number matches the tag of the builder released with it (`2026.12.4` for the tag `v2026.12.4`). A number used only for a tag, without an edition, stays empty and is not reused for anything else.
- Until `version` is raised, changes to the manual appear only at `/beta/`.
- To discard an edition, delete both the Release and the tag. Deleting only the Release stops the next deployment. Addresses that cite a discarded edition no longer open.

## Screen text

Text shown on the site is written as `"key": "text"` in `site/locales/ko.json`, `en.json` and `ja.json`. To change wording, edit only these files.

| Used in | How it is called |
| --- | --- |
| Builder | `tr('cite.button')` |
| Screen code (`assets/`) | `rsT('cite.button')`. The build writes the text of the language to `assets/strings.js` |
| Template (`template.html`) | `{{cite.button}}` |

- Add new text to every file under the same key. Placeholders such as `{name}` must match.
- `tests/language.test.js` catches missing or unused keys and Korean written directly in screen code.
- Build warnings and command messages are not kept here; they are written in Korean in the code.

## Builder layout

No site generator is used; `site/build/` builds everything itself. External packages are `markdown-it` and its footnote extension for Markdown, `yaml` for configuration files, `saxes` for checking XML, `entities` for HTML character references, and `playwright-core` for static images.

At the top of `site/` are the commands (`cli.js`, `init.js`), `store.js` called by the workflow (storing in Releases), `template.html`, the screen code in `assets/` and the screen text in `locales/`; the rest is in folders by role.

| Folder | What it does |
| --- | --- |
| `build/` | Builds one set of the site. `index.js` sets the order. Configuration (`config.js`), collecting documents (`project.js`, `sources.js`), addresses and table of contents (`site.js`), body (`documents.js`, `body.js`), pages (`template.js`, `pages.js`, `meta.js`, `backlinks.js`), site-wide files such as search and feeds (`outputs.js`), external library tags (`libs.js`), filling static images (`snaps.js`), translations (`translations.js`), joining the screen code (`screen.js`) |
| `markdown/` | `index.js` registers the syntax. GitHub syntax (`github.js`), code and math blocks (`blocks.js`, `dollarmath.js`), cross-references and numbering (`refs.js`, `numbering.js`), expanding files (`embeds.js`, `check.js`, `files.js`, `notebook.js`), links between documents (`links.js`) |
| `data/` | CSV tables, column descriptions and value checks, changed values in data, where data is used and which sections to reread, bibliography |
| `editions/` | Releasing editions (`publish.js`, `version.js`), comparison (`compare.js`, `diff.js`, `matcher.js`), freezing and archiving (`freeze.js`, `archive.js`), assembling the last edition and beta (`release.js`, `assemble.js`), the page comparing a past edition with the last one in the browser (`browser/`), corrections and retractions (`corrections.js`) |
| `output/` | `llms.txt` and per-document Markdown, sitemap and feeds, authors and DOI, the data bundle of a Release, site size |
| `preview/` | Preview and server, static images of expanded files (Chrome) |
| `shared/` | The text that reports what to fix, text, address and path functions, reading git, screen language |

- Change the design through the variables (fonts, body width, colors) at the top of `site/assets/style.css`. The [`theme.css`](../setup/configuration.en.md#changing-the-design-with-css) of document repositories uses these variables, so don't change their names or meanings. Screen behavior (theme, search, table of contents, top and bottom buttons, suggestions) has its source split by feature in `site/assets/site/`; the build joins the files in name order into a single `assets/site.js` (`build/screen.js`). Each file is wrapped in its own function; shared things go on `window.rsUi` (screen features) and `window.rsKit` (expanded files). A file takes what it needs from others at its top, so the defining file must have a lower number.
- CSS and JS addresses get a `?v=` value that changes with their content. Even though GitHub Pages caches files for 10 minutes, old CSS is not mixed in right after a deployment.

---

[← Feature list](../README.en.md#documents)
