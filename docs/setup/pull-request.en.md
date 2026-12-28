# Checking pull requests

Build the site without deploying before merging a PR. If there are problems that would block deployment, such as links not found, missing citation keys or a missing data file that a chart reads, the PR check fails.

## Setting it up

Add `.github/workflows/check.yml` to the document repository. Leave the deployment `site.yml` as it is.

```yaml
name: Check documents
on:
  pull_request:
permissions:
  contents: read
concurrency:
  group: check-${{ github.ref }}
  cancel-in-progress: true
jobs:
  check:
    uses: Easy-H/docvenance/.github/workflows/build.yml@v2
    with:
      deploy: false
```

- Don't add `pull_request` to `site.yml`; use a separate file. Sharing a `concurrency` group could let a PR cancel a running deployment, and checking needs no deploy permission.
- If you changed `docs_dir`, `site_repository` or `site_ref` in `site.yml`, write the same values here.
- To allow merging only when the check passes, make it required in the branch rules under the repository's Settings.

## Seeing the result

- Reasons for failure appear as errors in the run summary of the check, with file, line and how to fix. Errors with a known line are also marked on that line in the PR's "Files changed".
- When it passes, `site-preview` stays in the run summary's Artifacts for 7 days. Download and unzip it, run `npx serve` in that folder and open the address shown.
- The preview has no suggestion button and no released editions (`v/`), and releases none.

## Sections that use changed data

If a PR changes data, the run summary lists in a table the sections to read again. This is to avoid changing table values and forgetting the figures copied into the text. It only informs and does not fail the check. There is nothing to set.

| Changed data | Where to reread | How it is used |
| --- | --- | --- |
| data/population.csv | Population by region › Region A | Link in text, Table 1 |
| data/population.csv | Population trend › Flow | Chart 1 |

- What counts is the same as in [Evidence data](../visuals/data-usage.en.md). Sections using data that lists the changed material as its [source](../visuals/data-usage.en.md#writing-sources) appear too.
- If the same PR removes a table or deletes a file, it says "no longer used" or "file deleted". Newly added files and pure renames don't appear.
- Figures copied only as text without a link are not found. Put a link to the table in the section with the figures and it appears too.
- On your computer, see it with `docvenance build --base main`. Uncommitted changes are compared too.

## PRs from outsiders

To make static images, the check opens HTML pages contained in the PR in Chrome. Scripts in them run too. With `pull_request` and `contents: read` as above, it runs without permission to change the repository. Don't switch to `pull_request_target` or pass write permission or secrets.

---

[← Feature list](../README.en.md#documents)
