# Released editions and beta

Raise `version` in `configure.yaml` to a new value and deploy: the site as it is then is frozen as a released edition. Cited addresses keep opening even after you edit the documents, and later changes are shown separately under `/beta/`.

```yaml
version: 1.0          # change this value to release a new edition. false means editions are not managed
```

To manage the number in `CITATION.cff`, give its path in `metadata`. If that file has a `version`, it takes precedence over `version` in `configure.yaml`.

```yaml
metadata: CITATION.cff
```

In `site.yml`, give permission to store editions and keep deployments from overlapping.

```yaml
permissions:
  contents: write        # released editions are stored in a Release
  pages: write
  id-token: write
concurrency:
  group: pages
  cancel-in-progress: false   # do not cut off a deployment that is storing an edition
  queue: max
jobs:
  site:
    uses: chess-freak/outpost/.github/workflows/build.yml@v2
```

## Addresses

| Address | Contents |
| --- | --- |
| `<site>/` | The latest released edition. The text of that commit is rebuilt with the current builder |
| `<site>/beta/` | The most recent commit. Not listed by search engines |
| `<site>/v/<edition>/` | The whole site exactly as it was when released. Never rebuilt |
| `<site>/versions/` | The list of editions, and what changed in each since the one before |

**If there is an edition number but the first edition has not been released yet** (no permission, or errors in the text), the most recent commit is shown at `<site>/` with the note "Beta · There is no released edition yet". There is no "Cite" button then. "Copy beta link" copies the `/beta/` address from the start, so the link keeps pointing to the latest work after release.

## When an edition is released

| Edition number | What happens |
| --- | --- |
| A value used for the first time | The commit where the value first appears is released as a new edition. If it fails to build, the first later commit that succeeds is used. The first edition works the same way |
| Same as the latest edition, or a value used before | No new edition; the current released edition stays |
| None, or `false` | No new edition. If none was ever released, it is an ordinary site without editions; otherwise the latest edition stays at `<site>/` and later changes show under `/beta/` |
| The `metadata` file is missing or unreadable | Same as above. The reason is written in the build log |
| None, with `version: false` | Editions are not managed. Editions already released stay; only new ones are not made |

**Without editions** (the default), the most recent commit is shown at `<site>/`, and "Cite" contains the address of that commit. There is no "Beta" label, `/beta/` or `/versions/`.

- `version: false` takes precedence over `version` in `metadata`.
- The `metadata` path is relative to the document folder. A file at the repository root is written like `../CITATION.cff`.
- `cff-version`, `preferred-citation`, DOIs and git tags are not treated as edition numbers.
- If you push the commit that raises the number together with later changes, the later changes are not mixed into the edition; they appear only under `/beta/`.
- A commit with errors such as broken links is not released. Fix and push, and it is released under that number.
- Without `contents: write` in the workflow, the site is deployed but no new edition is made, and you are told. A site that releases no editions needs only `contents: read`.
- On deployment, the GitHub Actions run summary reports how many documents and data files changed since the latest edition.
- If the archive is missing a page of an edition or a shared file, the build says which and does not deploy.

## Citing and comparing

- "Cite" on a released edition includes the edition number and the `<site>/v/<edition>/…` address.
- "Compare with previous edition" shows added and removed text in the body, and you can step through the changes. The comparison is made only once, at release.
- If an image file changed while its address stayed the same, both the old and the new image are shown. Both editions need a record of their images, so this is not detected against editions released before that record was kept.
- A document removed in the latest edition keeps a page at its original address that says so and links to the last edition that had it. "View the latest edition" on older editions becomes "Not in the latest edition". A renamed file counts as removed and added.
- "Compare with latest edition", at the top of an older edition's pages and in `/versions/`, shows how that edition differs from the latest one, so a reader can check what changed after they cited it.
  - The reader's browser computes it at `<site>/_compare/`. No comparison files pile up as editions are added, and editions released earlier get the link at deploy time. The archived sources are not modified.
  - Without a document, it lists the documents added, changed or removed since. A renamed file counts as removed and added.
  - Only body text is compared; changes in data read by charts are not shown. It needs scripts turned on.
- Clicking the data update date of a table or chart shows [the values that changed](../visuals/csv-table.en.md#viewing-changed-values) since the previous edition.
- Links and search inside an edition stay inside it.

## Corrections and retractions

[Corrections and retractions](corrections.en.md) take effect without raising the edition number. Archived text is not changed; notices are added to the affected editions on every deployment.

If errors in the latest text block deployment and you must publish a notice first, add a manual input to `site.yml` and pass it as `notices_only`. `/beta/` stays at the last successful commit and only the current corrections and retractions are applied.

```yaml
on:
  push:
    branches: [main]
  workflow_dispatch:
    inputs:
      notices_only:
        description: Apply only corrections and retractions
        type: boolean
        default: false
jobs:
  site:
    uses: chess-freak/outpost/.github/workflows/build.yml@v2
    with:
      notices_only: ${{ inputs.notices_only || false }}
```

## Storage

Released editions are stored in GitHub Releases of the document repository. There is nothing to create or upload yourself.

- Releasing a new edition creates a Release with the tag `edition/<edition>` and attaches `site-archive-<number of editions>.zip`. One ZIP holds all editions so far, so a deployment downloads only the latest one. Ordinary deployments create no Release.
- Do not delete these Releases or the `edition/` tags. If you do, cited addresses stop opening. If a tag exists but its edition cannot be found, or the Release list cannot be read, nothing is deployed.
- The ZIP is uploaded to a draft and then published, so you can turn on [immutable releases](https://docs.github.com/en/code-security/concepts/supply-chain-security/immutable-releases) in the repository settings.
- The ZIP grows with each edition. A Release asset can be up to 2GiB, but the 1GB limit of Pages comes first.
- The job that opens document HTML has no write permission; a separate job does only the storing.
- Even if you rewrite the history of `main`, the `edition/` tags keep the released commits.
- Files that several editions use identically (CSV and TSV, PDF, images, the site's CSS, JS and map background) are stored once in `v/_objects/<content hash>/<file name>`. SVG, and files read by charts, web pages and `theme.css`, are kept per edition in their original paths.
- Every build checks that all shared files exist and are unchanged. If one is missing or differs, nothing is deployed.
- Things loaded from outside addresses (CDN libraries, external images) are not archived.

## Moving from the earlier approach

- A repository that only had `CITATION.cff` should write `metadata: CITATION.cff` in `configure.yaml`. Without it the edition number, authors, DOI and license are not read, and the build log says so. Editions released before are rebuilt reading `CITATION.cff` as before.
- The `archive_versions` input is gone. Remove it from `site.yml`.
- Pages archived earlier at `<site>/v/<commit>/` still open. Those on the `site-archive` branch are added to the ZIP when the first edition is released. The branch is no longer written, so you may delete it after checking that the first Release exists and old addresses open.
- The time machine is gone. A `time_machine` entry in `configure.yaml` does not fail the build. A `?v=<commit>` address copied from the time machine opens the latest released edition, and says it is not that version and links to the commit on GitHub.

## When you run out of space

A GitHub Pages site can be up to 1GB. Each build writes the total size to the run summary, split into the latest site and archived editions. From 700MB it also lists large files and files with identical content, and above 1GB it does not deploy. The previously deployed site then stays.

1. [Move download-only material to Releases](release.en.md#material-to-keep-off-the-site).
2. If that is not enough, leave this repository's site as it is and continue the work in a new repository. Cited addresses do not change.

---

[← Feature list](../README.en.md#documents)
