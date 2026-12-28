# Previewing on your computer

See the documents as a site while writing, without deploying. Each time you save a file it rebuilds and reloads the browser. Uncommitted content shows too.

With git commits, [released editions, `/beta/` and `/v/<edition>/`](../citation/archive.en.md) are shown separately as on the site on GitHub. No internet or `gh` is needed.

| Address | What you see |
| --- | --- |
| `/` | The latest edition. The working folder if there is none yet |
| `/beta/` | The working folder (uncommitted edits included) |
| `/v/<edition>/` | Rebuilt from the commit of that edition |

- Released editions are found by the `edition/<edition>` tags that deployment adds. Keep the repository up to date with `git fetch --tags`.
- If you raise `version` ([released editions](../citation/archive.en.md)) and **commit**, you can see the new edition before pushing. Without a commit no edition is added.

## Preparation

You need [Node.js](https://nodejs.org) 22 or later and Git. Install once.

```sh
npm install -g github:Easy-H/docvenance#v2
```

Nothing is added to the document repository.

## Writing

Run it in the document repository folder and a browser opens. Press `Ctrl+C` to stop.

```sh
docvenance preview
```

To look once without installing, use `npx github:Easy-H/docvenance#v2 preview`.

| Option | Meaning |
| --- | --- |
| `document folder` | View documents in another folder, e.g. `docvenance preview ../manchurian-expansion`. If you [deploy only one folder](getting-started.en.md#building-only-one-folder-as-a-site), name it, e.g. `docvenance preview docs` |
| `--port number` | Default 8000. If in use, the next number |
| `--no-open` | Don't open a browser; just print the address |
| `--repo owner/name` | GitHub repository. By default taken from git's `origin` address |
| `--endpoint address` | Suggestion intake. With it, the suggestion button shows too |

- Problems that would block deployment, such as broken links, appear in the window where you ran the command. You can still view the pages.
- The built site goes to a temporary folder and is deleted when you stop.
- With git commits, built editions are kept in `_build/preview/` in the document folder, so next time only new ones are built. git ignores `_build/`. They are rebuilt if the builder changes or an edition's commit disappears from history, and you may delete them any time.

## How it differs from the deployed site

- Static images for printing are not made. To see how maps and charts print, build as below.
- "Last updated" reflects only what is committed.
- Past editions are rebuilt with the builder you have installed, so they may look slightly different from the ones frozen at release.
- There are no `/v/<commit>/` pages archived before edition numbers.

## Building exactly like the deployed site

```sh
docvenance build     # builds into _build/site. Chrome is needed for static images
npx serve _build/site
```

git ignores `_build/` by itself, so you need not list it in `.gitignore`. You can build elsewhere with `--out folder`. That folder is emptied first, and you have to make git ignore it yourself.

## New versions

Deployment always uses the builder's `v2` tag, but the installed command stays as when you installed it. If it looks different from the deployed site, run the install command again.

---

[← Feature list](../README.en.md#documents)
