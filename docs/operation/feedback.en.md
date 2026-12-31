# Suggestions

Suggestions received through the "!" at the bottom right of the site are filed as GitHub issues in the document repository. Write one of two methods in `configure.yaml`.

| Method | Readers | Preparation |
| --- | --- | --- |
| [Intake service](#connecting-the-intake-service) | Send without signing in | Install a GitHub App and create a label named `제안`. An intake service is already running, so you don't need to make one |
| [GitHub's new issue page](#without-an-intake-service) | File it with a GitHub account | None |

## Connecting the intake service

1. On the [intake GitHub App page](https://github.com/apps/research-site-relay), press "Install" and choose the repository that receives suggestions. If your account has it installed already, go to "Configure" and add the repository under Repository access.
2. Create a label named `제안` ("suggestion" in Korean; the name must be exactly this) in that repository.
3. Put the intake address in `configure.yaml` and push. After deployment the "!" button appears on the site.

   ```yaml
   feedback:
     endpoint: https://research-site-relay.revulet.workers.dev
   ```

The site must be at `<owner>.github.io/<repo>/`. To run the intake service yourself, see [Running your own intake service](../development/relay-setup.en.md).

You may also write it in the `feedback_endpoint` input of the workflow; if both exist, the input is used. The reader's browser calls the intake address directly, so it is visible on the site wherever you write it. In a repository that manages editions, a changed address applies to the main address and `/beta/` right away, while already archived `/v/<edition>/` keep the one from their release.

## Without an intake service

```yaml
feedback:
  mode: github-url
```

Fill in the "!" form and press the button: GitHub's new issue page opens with the title and body filled in. It is filed only when you submit it there. If there is an intake address, `mode` is not used.

- A GitHub account is required. Contact details are not collected.
- If the text is too long for the address (from around 500 characters for Korean), it is copied so that you can paste it into the new page.
- Outsiders cannot add the `제안` label, so "Suggestions for this page" picks from the 100 most recent open issues regardless of label.

## Suggesting on a selected passage

Select text in the body and "Suggest a change here" appears. Press it to open the form with the selected text as a quotation. After selecting with the keyboard, Tab to the button.

- The issue gets the quotation, a link to the nearest heading and a link to the edition being viewed, before the suggestion. If you were viewing [`/v/<edition>/`](../citation/archive.en.md), that edition is kept.
- Quotations are included up to 1,000 characters and shortened beyond. Footnote numbers and images are left out, and math is written in TeX. "Remove" in the form deletes the quotation.
- The quotation is sent as part of the suggestion, so the intake service need not be redeployed. It counts toward the 10,000-character limit of a suggestion.

## Flow

```
The suggestion form on the site
  → relay (/submit): checks the repository allow list, page address, origin and request count
  → creates an issue with the `제안` label in that repository
```

- The form sends the name of the repository the page belongs to. The relay creates an issue only if that repository is in `ALLOWED_REPOS`, the origin matches `ALLOWED_ORIGINS`, and the page address belongs to that repository's site (`<origin>/<repo>/`).
- `ALLOWED_ORIGINS` takes several values separated by commas, and `*` may stand for a subdomain (`https://*.github.io`). For github.io sites, a repository accepts only requests from its owner's site (`https://<owner>.github.io`).
- Contact details are accepted only when the sender checks "I agree to have it posted on the public issue", and are put in the issue body. Unchecked, they are neither sent nor stored.
- The intake address is visible on the site. The GitHub App's private key (or token) is only in Cloudflare secrets. Abuse is limited by origin checks, app installation checks, rate limits (per minute: 5 per IP, 30 per repository, 120 overall) and a hidden field.

## Seeing received suggestions

The suggestion dialog reads the repository's `제안` issues through the GitHub API, shows those for the current document and puts the count on the button. The document is identified by `<!-- doc: path -->` in the issue body (added by the intake service) or by the page address. Each visitor can call the GitHub API 60 times an hour, so the list is kept in the browser for 5 minutes.

---

[← User guide](../guide.en.md)
