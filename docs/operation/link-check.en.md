# Checking external links

Broken links inside the repository are found on every build. Addresses on other sites are not checked in the build, because results depend on the state of their servers. Check them yourself with [lychee](https://github.com/lycheeverse/lychee) when needed.

Add `.github/workflows/links.yml` to the document repository. To check, choose "External links" in the repository's Actions and press "Run workflow".

```yaml
name: External links
on: workflow_dispatch
permissions:
  contents: read
jobs:
  links:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: lycheeverse/lychee-action@v2
        with:
          args: --scheme https --scheme http --max-concurrency 4 --timeout 20 --no-progress './**/*.md' './**/*.bib'
          fail: false
```

Results appear as a table in the run summary. A failed check does not affect deployment.

## Reading the results

| Result | Meaning | What to do |
| --- | --- | --- |
| 404, 410 | The page does not exist | Check in a browser and fix the address |
| 403, 429 | Automated checks were blocked | It may not be broken. Check in a browser |
| 5xx, timeout | The server may be briefly down | Check again in a few days |

- For a vanished page, find the old version in the [Internet Archive](https://web.archive.org) and use that address. Saving pages you will cite there lets you check them even if they disappear.
- For papers, a DOI lasts longer than a web address.
- It is not run on a schedule ([rule 6](https://github.com/chess-freak/outpost/blob/main/docs/development/principles.en.md#6-core-features-work-with-static-hosting-alone)).

---

[← Feature list](../README.en.md#documents)
