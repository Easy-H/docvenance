# Versions and data bundles

Pushing a tag such as `v1.0` to the repository creates a GitHub Release and attaches a ZIP of the data. Readers can get the data of that version and recompute without downloading the whole repository. Connected to [Zenodo](https://zenodo.org), it also gets a DOI for each version.

This is not done on every site deployment. People decide with a tag which point is announced as a version.

## Setting it up

Add `.github/workflows/release.yml` to the document repository. Leave the deployment `site.yml` as it is.

```yaml
name: Release
on:
  push:
    tags: ['v*']
permissions:
  contents: write
jobs:
  release:
    uses: chess-freak/outpost/.github/workflows/release.yml@v2
```

Then push a tag.

```bash
git tag v1.0
git push origin v1.0
```

- If you changed `docs_dir`, `site_repository` or `site_ref` in `site.yml`, write the same values here under `with`.
- With problems that would block deployment, such as broken links, no Release is made. Put a new tag on the fixed commit.
- Tags containing `-`, such as `v1.0-rc.1`, are marked as pre-releases.
- If you created the Release on GitHub first, its description is kept and only the data is attached.
- With `with: { dry_run: true }`, it only bundles and makes no Release. The result stays in the run's Artifacts as `release` for 7 days.

## What goes into the bundle

Only files listed in `resources` of [`datapackage.json`](../visuals/csv-table.en.md#column-descriptions). Data used in documents but not listed is reported in the run log. If nothing is listed, a Release is made without a ZIP.

| File | Contents |
| --- | --- |
| Files in `resources` | With the folder structure kept |
| `datapackage.json` and separate column descriptions (`schema`) | Meaning, units and sources of columns |
| `LICENSE`, `CITATION.cff` | From the repository root if the document folder has no license |
| `MANIFEST.json` | Repository, version, commit, and size and SHA-256 of each file |

- The content of the commit the tag points to is packed.
- It fails if a listed file is not in the repository or is in Git LFS. Data given as internet addresses is not included, and you are told.
- The bundle is public. Don't list data that must not be public in `resources`.

## Material to keep off the site

Put large download-only material, such as full datasets or high-resolution originals, in a folder starting with `_`, like `_raw/`. Such folders are not copied to the site, but files listed in `resources` are still bundled.

```json
{ "name": "survey", "resources": [{ "name": "full", "path": "_raw/full.csv" }] }
```

- Keep `datapackage.json` in a folder that does not start with `_`.
- Documents cannot link to these files directly. Write a Release address with a fixed version, such as `https://github.com/<owner>/<repo>/releases/tag/v1.0`. An address with `latest` will point to different data when a new version appears.
- Don't move data that the tables and charts of the text read. The evidence must be visible on the site even if Releases do not open.
- If you move a file that was already on the site, its address stops opening.

## Release description

It lists data added, changed or removed since the previous version, [the sections that use that data](../setup/pull-request.en.md#sections-that-use-changed-data) and new [corrections and retractions](corrections.en.md), followed by the change list GitHub generates. You can edit it on GitHub afterwards.

## Making it on your computer

```bash
npx github:chess-freak/outpost#v2 bundle --version v1.0
```

The ZIP and description (`notes.md`) are created in `_build/release`. Uncommitted content is not included. Use this to upload to Zenodo or an institutional repository yourself.

## Getting a DOI from Zenodo

1. Sign in to Zenodo with your GitHub account and turn on this repository. The repository owner has to do this once.
2. Push a tag to create a Release.
3. Check that a record appeared on Zenodo. Whether it also picks up Releases created by the action has not yet been verified with a real repository. If there is no record, create the Release on the GitHub page and use the action only to attach data.
4. There is one DOI per version and one representing all versions. Writing the representative DOI in `doi` of [`CITATION.cff`](page-info.en.md#citationcff) also shows it in the site's citations. You need not change it for each new version.

On the first record, also check whether Zenodo stores the data ZIP or the source ZIP GitHub makes. Files to leave out of the source ZIP go in `.gitattributes`. It does not affect the data ZIP.

```gitattributes
drafts/ export-ignore
```

---

[← Feature list](../README.en.md#documents)
