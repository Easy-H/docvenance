# Adding a site to your document repository

## Creating it with a command

Run it in the document repository folder (Node.js 22 or later). If your documents are in one folder only, name it, as in `init docs`.

```sh
npx github:chess-freak/outpost#v2 init
```

It creates `site.yml` (deployment) and `check.yml` ([PR checks](pull-request.en.md)) in `.github/workflows/`, a [`configure.yaml`](configuration.en.md) that [leaves agent instruction files off the site](configuration.en.md#leaving-files-out-of-the-site), and a first page if there is no `README.md`. Existing files are not modified. Then choose "GitHub Actions" as the Source under Settings → Pages (free accounts need a public repository) and push. When deployment finishes, see it at `https://<owner>.github.io/<repo>/`. Progress and reasons for failure are shown in the repository's Actions tab.

## Creating it yourself

1. Add `.github/workflows/site.yml`.

   ```yaml
   name: Document site
   on:
     push:
       branches: [main]
     workflow_dispatch:
   permissions:
     contents: write       # stores released editions
     pages: write
     id-token: write
   concurrency:
     group: pages
     cancel-in-progress: false
     queue: max
   jobs:
     site:
       uses: chess-freak/outpost/.github/workflows/build.yml@v2
       with:
         # Suggestion intake address. Without this line there is no suggestion ("!") button.
         feedback_endpoint: https://research-site-relay.revulet.workers.dev
   ```

2. Before deploying, run `npx github:chess-freak/outpost#v2 preview` in the document repository folder to check the site (needs Node.js 22 or later, [details](preview.en.md)). Deployment works without this.
3. Under the repository's Settings → Pages, choose "GitHub Actions" as the Source (free accounts need a public repository).
4. To accept suggestions, install the [intake GitHub App](https://github.com/apps/research-site-relay) on that repository (if already installed on your account, add the repository under the app's Repository access). Also create a label named `제안` in the repository. Anyone can install it on their own repository, and the site must be at `<owner>.github.io/<repo>/`.

Writing `version` in `configure.yaml` releases [editions](../citation/archive.en.md), and later edits show under `/beta/`. Without it, editions are not managed and the latest commit is shown.

## Workflow inputs

| Input | Default | Meaning |
| --- | --- | --- |
| `feedback_endpoint` | Empty | Suggestion intake address. Empty follows [`feedback` in `configure.yaml`](../operation/feedback.en.md) |
| `docs_dir` | Empty | Folder to build as the site. Empty means the whole repository ([Building only one folder as a site](#building-only-one-folder-as-a-site)) |
| `site_repository` | `chess-freak/outpost` | Repository to fetch the builder from. Your fork, if you forked |
| `site_ref` | `v2` | Branch or tag of the builder |
| `notices_only` | `false` | Leaves out the latest text and applies only corrections and retractions ([released editions](../citation/archive.en.md#corrections-and-retractions)) |
| `deploy` | `true` | `false` checks the build only, without deploying or storing editions ([PR checks](pull-request.en.md)) |

## Using the beta builder

To try features that are not released yet, use the `main` branch instead of the `v2` tag. `@main` in `uses` selects only the workflow, and `site_ref` selects the builder, so write both. If you already have `with`, add the `site_ref: main` line to it.

```yaml
jobs:
  site:
    uses: chess-freak/outpost/.github/workflows/build.yml@main
    with:
      site_ref: main
```

- Features of the beta builder are described in the [beta manual](https://chess-freak.github.io/outpost/beta/en/). The front page of the manual site is the last released edition and may not have them.
- If you call `release.yml`, change it the same way.
- To check before deploying, use `npx github:chess-freak/outpost#main preview`.
- Changes merged to `main` apply from your next deployment. Settings or behavior may change without notice. To go back, write `@v2` again and remove the `site_ref` line.

## Building only one folder as a site

In a repository with both code and documents, pick only the document folder.

```yaml
    with:
      docs_dir: docs
```

- The [configuration](configuration.en.md) file `configure.yaml` also goes in that folder, and paths in it are relative to that folder.
- The first page is that folder's `README.md`. For another document, write it in `home` of `configure.yaml`.
- Links to files outside the folder, such as `../src/main.py`, go to that file on GitHub. Outside files can't be [expanded](../visuals/graph.en.md) or previewed, so keep charts and data inside the document folder.
- Write the same value in `check.yml` ([PR checks](pull-request.en.md)).

## Table of contents rules

The table of contents follows the folder structure. A folder's `README.md` is its first page and its H1 is the section name. A folder without a README uses the name written in `nav.folders` of [`configure.yaml`](configuration.en.md). Otherwise a built-in name (cases, sources, etc.) or the folder name appears. A page name is the H1 of the document.

The order of the table of contents follows the order of links in `README.md`. No numbers in file names are needed: write the links in the order you want them read. Opened on GitHub, that list is also the order.

```markdown
- [Preparation](setup/install.md)
- [Writing your first page](setup/first-page.md)
- [Adding images](visuals/images.md)
```

- The order inside a folder follows that folder's `README.md`. If it has no links, the `README.md` of the parent folder is followed.
- The order of folders (sections) is set by where their documents are first linked.
- Documents and folders not linked come after, by name. Within a folder, documents come before subfolders.
- Links inside introductory text count too.
- To set only the folder order separately, write `nav.order` in [`configure.yaml`](configuration.en.md). It precedes the linked order.

`notes.md` and `notes/README.md` both have the address `/notes/`, so they can't coexist. The same goes for a `notes/index.html` file. If addresses collide, the build stops and names the files; rename one or merge them.

## Deployment flow

```
Push to the document repository
  → the repository's site.yml calls build.yml
  → the site is built and deployed to https://<owner>.github.io/<repo>/
```

---

[← Feature list](../README.en.md#documents)
