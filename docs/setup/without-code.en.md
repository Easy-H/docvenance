# Getting started without code

Make a site by writing documents, without programming. Write in [Markdown](https://docs.github.com/en/get-started/writing-on-github/getting-started-with-writing-and-formatting-on-github/basic-writing-and-formatting-syntax); the initial setup is done once in the browser.

After that there are two ways to write.

| Way | Preparation | Suits |
| --- | --- | --- |
| **GitHub Desktop + VS Code** (recommended) | Install two programs | Writing regularly, or handling long texts and several files |
| Browser | None | Trying it out first, or fixing a typo right away |

Four words to know.

| Word | Meaning |
| --- | --- |
| Repository | A folder holding documents and images. The history of changes is kept with it |
| Commit | Recording a change in the history. In the browser, committing puts it on the site |
| Push | Uploading commits from your computer to GitHub. Only then do they reach the site |
| Actions | GitHub's automatic job that builds the site each time you save |

## Let an AI write

You can let an AI write the text and only upload the files yourself. Do it in this order.

1. Follow [Once, at the start](#once-at-the-start) to make the repository and the site.
2. Copy the text below into an AI chat and write what you want on the last line. The button at the top right of the box copies it.
3. Paste what you get into **Add file → Create new file**, as in [Writing in the browser](#writing-in-the-browser).

```text
Write a Markdown document for me. outpost (https://chess-freak.github.io/outpost/llms.txt) turns it into a website.

- Use ordinary Markdown only. Do not invent new notation.
- The first line is "# Title". It becomes the name of the document.
- The file name has no spaces and ends in .md. Tell me what to call it.
- Write other documents as [text](filename.md) and images as ![description](filename.png).
- A CSV file shows as a table when [table description](filename.csv) is alone on its own line.
- Link only to files I said I will upload. A link to a missing file stops the site from being built.
- Do not make up numbers or sources. Ask me if you don't know.

What I want to write: 
```

If Actions shows a red mark, paste the error text to the AI and ask it to fix it. The instructions above are enough even if the AI cannot open the address. Do not put anything that must not be public into the AI or the repository.

## Once, at the start

### 1. Make a repository

1. Sign up and sign in to [GitHub](https://github.com).
2. In [create a new repository](https://github.com/new), type a name. It goes into the site address, so keep it short and in Latin letters.
3. Choose **Public**, turn on the item that adds a README (Add a README file), and create it.

> [!IMPORTANT]
> A free account can make a site only from a public repository. Anyone can read writing in a public repository, so don't upload anything that must not be known.

### 2. Turn on the site

In the repository's **Settings → Pages**, choose **GitHub Actions** as the **Source**. Do this before the next step.

### 3. Add the file that builds the site

1. On the repository's first page, press **Add file → Create new file**.
2. In the file name box, type `.github/workflows/site.yml` exactly. Typing `/` makes a folder.
3. Paste the content below as it is. Don't change the indentation.

   ```yaml
   name: Document site
   on:
     push:
       branches: [main]
     workflow_dispatch:
   permissions:
     contents: write
     pages: write
     id-token: write
   concurrency:
     group: pages
     cancel-in-progress: false
     queue: max
   jobs:
     site:
       uses: chess-freak/outpost/.github/workflows/build.yml@v2
   ```

4. Press **Commit changes**.

After a few minutes the site opens at `https://<your GitHub name>.github.io/<repository name>/`. The first page is the content of `README.md`.

## Writing on your computer (recommended)

### Installing

1. [GitHub Desktop](https://desktop.github.com): downloads and uploads documents. After installing, sign in with your GitHub account.
2. [Visual Studio Code](https://code.visualstudio.com): the editor you write in.

### Writing and uploading

1. In GitHub Desktop, press **File → Clone repository** and pick your repository. The document folder appears on your computer.
2. Press **Open in Visual Studio Code**, edit the documents and save. See how the text looks with ⌘⇧V (Ctrl+Shift+V on Windows).
3. Back in GitHub Desktop, write what you changed in **Summary** at the bottom left and press **Commit to main**.
4. Press **Push origin**. Only after this does it reach the site.

If you also edited elsewhere (the browser or another computer), press **Fetch origin** before writing, and **Pull origin** if it appears.

### Seeing the site before uploading

VS Code's Markdown preview does not show expanded tables, charts or the table of contents. To see the site as it will be before uploading, **you need Node.js and Git.** If you only write and upload, you need not install them.

1. Install the LTS version (22 or later) of [Node.js](https://nodejs.org).
2. Install [Git](https://git-scm.com/downloads). The Git inside GitHub Desktop can't be used by the command below. On a Mac you may also follow the installer that appears the first time you use `git`.
3. Restart VS Code, press **Terminal → New Terminal**, paste the line below and press Enter. If asked `Ok to proceed?`, press `y`.

   ```sh
   npx github:chess-freak/outpost#v2 preview
   ```

4. The site opens in the browser. It reloads every time you save. To stop, press `Ctrl+C` in the terminal.

> [!TIP]
> If Windows says it can't run `npx.ps1`, press the arrow next to `+` at the top right of the terminal, choose **Command Prompt** and run it again.

Details are in [Previewing on your computer](preview.en.md).

## Writing in the browser

| What you want | How |
| --- | --- |
| Edit text | Open the file and press the pencil button. Edit, then **Commit changes** |
| New document | **Add file → Create new file**. End the name with `.md`, as in `minutes.md`. The `# title` on the first line becomes the document name |
| Group documents | Type a name like `cases/first.md` to make a `cases` folder, grouped in the table of contents too |
| Link to another document | `[Minutes](minutes.md)` |
| Add an image | Upload with **Add file → Upload files**, then `![description of map](map.png)` |
| Show a table file | Upload a CSV file and write `[Population by region](population.csv)` alone on a line |

On your computer, file names and links are written the same way. Make files in the folder or move them in. It is easier not to use spaces in file names: links break at spaces.

Before saving, you can press **Preview** on the edit screen to see the look. Things expanded only on the site, such as table files, show as links in Preview.

## Checking it reached the site

In the repository's **Actions** tab, a job appears for each change.

- **Green mark:** it is on the site. If you don't see it, reload.
- **Red mark:** it was not applied and the site keeps the previous content. Open the job: it says which line of which file is wrong and how to fix it. A link to a missing file is a common cause. Fix, save, and it builds again.

If you did step 2 after adding `site.yml`, the first job ends red. In the Actions tab choose "Document site" and press **Run workflow**.

## Going further

Make a `configure.yaml` file at the top of the repository. Everything is optional.

```yaml
title: Our group's notes     # site name
language: en                 # screen language
feedback:
  mode: github-url           # the "!" button that lets readers leave opinions as GitHub issues
```

- To fix editions that readers can cite, see [released editions](../citation/archive.en.md).
- To correct or withdraw something you announced, see [corrections and retractions](../citation/corrections.en.md).
- Other settings are in [Configuration](configuration.en.md).

---

[← Feature list](../README.en.md#documents)
