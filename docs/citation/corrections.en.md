# Corrections and retractions

When you correct or withdraw a result you have already published, tell readers what changed and why. Write the reason in an ordinary Markdown document, and say which document it corrects in [`configure.yaml`](../setup/configuration.en.md).

```yaml
corrections:
  - doc: population by region.md       # the document concerned
    type: correction                   # correction | retraction
    date: 2027-01-10                   # date announced
    notice: notices/2027-population.md # document with the reason
    editions: ["1.0"]                  # affected edition numbers, quoted. Omit to notify all editions
    replacement: population by region 2.md   # document to read instead (optional)
```

- A notice appears under the title of the document. A retracted document also says so first when "Cite" is opened.
- A page collecting all corrections and retractions, newest first, is created at `<site>/_corrections/` and linked at the bottom of pages. Documents hidden from the table of contents (`nav.hide`) are not listed there.
- To point to a page archived before edition numbers were used (`/v/1a2b3c4d5e/…`), write at least the first 7 characters of the commit hash, as in `versions: ["1a2b3c4d5e"]`. If there is no archived page, it links to that commit on GitHub.
- A retracted document stays on the summary page even if you delete it. But the address you gave out stops opening, so it is better to keep it with the notice.
- No notice appears on GitHub. If you also link to the correction document in the body, GitHub readers will know.
- Naming a missing document, or a wrong date or edition form, fails the build.

## Released editions

The text of [released editions](archive.en.md) is not changed. Notices are added to the pages, `index.md`, "Cite" and `llms.txt` of affected editions on every deployment. They apply without raising the edition number, and a newly written reason document opens under `/beta/`.

---

[← Feature list](../README.en.md#documents)
